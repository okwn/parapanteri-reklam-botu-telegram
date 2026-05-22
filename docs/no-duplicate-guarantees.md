# ppreklambildiri Publishing System — No-Duplicate Guarantees

## Overview

The advertising publishing system sends scheduled Telegram messages via a scheduler loop + BullMQ queue architecture. This document explains how duplicate sends are prevented even under adversarial conditions: restarts, Redis reconnects, worker crashes, and API failures.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Scheduler Loop                          │
│  Runs every 15s (configurable via SCHEDULER_TICK_SECONDS)   │
│  Finds ACTIVE campaigns with nextSendAt <= now             │
│  Uses DB-level lock to prevent multi-instance collisions   │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              Idempotency Guard (DB)                         │
│  CampaignDelivery.idempotencyKey = campaignId:timestamp    │
│  UNIQUE constraint on (campaignId, scheduledFor)            │
│  If row exists as SENT/QUEUED → skip                       │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              BullMQ Queue (campaign-publish)               │
│  Job ID = idempotencyKey                                    │
│  BullMQ ignores duplicate job IDs                           │
│  Retry: exponential backoff for TRANSIENT errors           │
│  No retry for PERMANENT/CLIENT errors                       │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              Publish Worker                                 │
│  Verifies delivery still QUEUED (idempotent)               │
│  Sends to Telegram                                          │
│  Transactional update on success:                          │
│    delivery.status = SENT                                  │
│    campaign.sentCount += 1                                 │
│    campaign.nextSendAt = now + intervalMinutes              │
│    group.lastMessageAt = now                               │
│  Failure classification → retry or mark FAILED              │
└─────────────────────────────────────────────────────────────┘
```

---

## No-Duplicate Guarantees

### 1. Scheduler Lock (Distributed Mutex)

**Problem:** Multiple scheduler instances (e.g., after a restart) could select the same campaign in the same tick.

**Solution:** A `SchedulerLock` table with a unique `lockKey = 'scheduler:lock'`. Before processing, the scheduler atomically upserts the lock with `lockedUntil = now + 2min` and `ownerId = this worker`. Only the owner can proceed. The lock auto-expires, so crashes don't deadlock the scheduler.

```typescript
// Pseudocode
const lockAcquired = await prisma.schedulerLock.upsert(...) // atomic
if (lockAcquired.ownerId !== myId) skip
```

### 2. Deterministic Idempotency Key

**Problem:** "Just check if a delivery exists" is fragile — two schedulers could both see no delivery and both create one.

**Solution:** The idempotency key is deterministic: `campaignId + scheduledFor timestamp`.

- `scheduledFor` = `campaign.nextSendAt` at selection time (the planned send time, not `now`)
- This means the same logical delivery always gets the same key, even across restarts
- Example: `campaign123:1735831200000`

### 3. Database Unique Constraint (Ultimate Gate)

**Problem:** Code can have bugs. BullMQ job IDs could collide. Race conditions exist.

**Solution:** `CampaignDelivery.idempotencyKey` has a `UNIQUE` index at the DB level.

```prisma
idempotencyKey   String   @unique
@@unique([campaignId, scheduledFor])
```

If two schedulers somehow both reach the creation step, the DB rejects the second insert. The code catches this and skips gracefully.

### 4. BullMQ Job ID Deduplication

**Problem:** A job could be re-enqueued after a network failure, before the first attempt completes.

**Solution:** BullMQ job IDs are set to the idempotency key. According to BullMQ behavior, if a job with the same ID already exists in the queue (and has not completed/failed), the duplicate is ignored. This is a second line of defense.

### 5. Idempotent Worker Processing

**Problem:** A job could start processing, succeed in sending to Telegram, crash before updating the DB, and then be retried.

**Solution:** The publish worker checks `delivery.status` before doing anything:

```typescript
const delivery = await prisma.campaignDelivery.findUnique(...)
if (delivery.status !== 'QUEUED') return // Already processed
```

If the job is retried, the second attempt sees `status = SENT` and exits immediately. No double-send.

---

## Failure Classification

All Telegram API errors are classified to decide retry strategy:

| HTTP Code | Error | Type | Action |
|-----------|-------|------|--------|
| 401 | Invalid bot token | PERMANENT | Mark campaign ERROR, log critical |
| 403 | Bot blocked by user | PERMANENT | Mark group inactive |
| 403 | No send rights | PERMANENT | Mark group inactive |
| 400 | Invalid file_id | PERMANENT | Mark campaign ERROR after 3+ failures |
| 400 | Chat not found | PERMANENT | Mark delivery FAILED |
| 429 | Rate limited | TRANSIENT | Retry after `retry_after` delay |
| 500/502 | Telegram server error | TRANSIENT | Exponential backoff retry |
| Network | DNS/timeout/reset | TRANSIENT | Exponential backoff retry |

**PERMANENT errors:** Mark delivery FAILED, do not retry.
**TRANSIENT errors:** Throw to trigger BullMQ backoff retry (max 5 attempts).

---

## Rate Limit Protection

### Group-Level Rate Limiting

`TelegramGroup.minIntervalMinutes` enforces a minimum gap between messages to the same group.

Before enqueueing, the scheduler checks:

```typescript
if (group.lastMessageAt && now < group.lastMessageAt + minIntervalMinutes) {
  // Skip this campaign for this tick
}
```

### Telegram Retry-After (429)

When Telegram returns HTTP 429, the `retry_after` value (in seconds) is extracted from the response and stored in the `TelegramError.retryAfterMs`. The error is thrown as `TRANSIENT` so BullMQ's backoff can respect it.

### Global Concurrency

`PUBLISH_CONCURRENCY` (env, default 5) controls how many publish jobs run concurrently per worker instance.

---

## Campaign Lifecycle

```
DRAFT → ACTIVE (admin starts campaign)
  |
  v
[Scheduler loop picks up campaign with nextSendAt <= now]
  |
  v
Creates CampaignDelivery (QUEUED) → Enqueues BullMQ job
  |
  v
[Worker processes job] → sendToGroup()
  |
  ├── SUCCESS: delivery = SENT, campaign.sentCount += 1
  |              campaign.nextSendAt = now + intervalMinutes
  |              Check: sentCount >= maxSends? → COMPLETED
  |              Check: now > endAt? → COMPLETED
  |
  ├── TRANSIENT FAIL: throw → BullMQ retry (up to 5x)
  |
  └── PERMANENT FAIL: delivery = FAILED, campaign.status updated
```

---

## Recovery Scenarios

### Scenario: Worker crashes after Telegram send, before DB update

**Recovery:** Job is retried. Worker sees `delivery.status = SENT` (from the first attempt that actually succeeded before the crash) and exits. Telegram message was sent only once.

### Scenario: Scheduler restarts mid-tick

**Recovery:** Lock auto-expires after 2 minutes. New scheduler instance acquires the lock and re-runs the tick. Already-queued deliveries are skipped because they exist with status `QUEUED` or `SENT`.

### Scenario: Redis connection drops during job enqueue

**Recovery:** BullMQ connection has `reconnectOnError` configured. On reconnect, pending jobs are retried. The idempotency key ensures no duplicate enqueue.

### Scenario: Two scheduler instances start simultaneously

**Recovery:** Only the one that wins the lock (DB upsert) proceeds. The other skips. The lock's `lockedUntil` prevents indefinite blocking if the winner crashes.

### Scenario: Campaign reaches maxSends exactly

**Recovery:** Check happens in scheduler (before enqueue) and in worker (after send). Campaign is marked `COMPLETED`. Scheduler will not select it in future ticks.

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `SCHEDULER_TICK_SECONDS` | 15 | How often the scheduler runs |
| `SCHEDULER_BATCH_SIZE` | 50 | Max campaigns processed per tick |
| `SCHEDULER_LOCK_TTL_MINUTES` | 2 | Lock auto-expire time |
| `PUBLISH_CONCURRENCY` | 5 | Max concurrent publish jobs per worker |
| `REDIS_URL` | `redis://localhost:6382/0` | Redis connection |
| `TELEGRAM_BOT_TOKEN` | (required) | Bot token for sending messages |

---

## API Endpoints

### `GET /api/scheduler/status`
Returns scheduler health: lock status, due campaigns, queued deliveries, last tick time, last error.

### `GET /api/queue/status`
Returns BullMQ queue metrics: waiting, active, failed, completed counts, rate limit info.

---

## Testing Strategy

Tests verify:
1. No duplicate deliveries after concurrent scheduler ticks
2. Same idempotency key doesn't create second delivery (retry case)
3. Campaign completes after reaching maxSends
4. Campaign pauses when group is inactive
5. Campaign completes when endAt has passed
6. Rate limit guard prevents immediate re-sends
7. buildIdempotencyKey is deterministic
8. Unique constraint rejects duplicate idempotency keys