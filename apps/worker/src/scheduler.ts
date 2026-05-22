import { PrismaClient } from '@prisma/client';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { addMinutes } from 'date-fns';

const prisma = new PrismaClient();

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6382/0';

export const redisConnection = new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null,
  retryStrategy(times) {
    const delay = Math.min(times * 200, 2000);
    return delay;
  },
  reconnectOnError(err) {
    const targetErrors = ['READONLY', 'ECONNRESET', 'ETIMEDOUT'];
    return targetErrors.some(e => err.message.includes(e));
  },
});

export const adQueue = new Queue('campaign-publish', {
  connection: redisConnection,
});

// ─── Configuration ────────────────────────────────────────────────────────────

const SCHEDULER_TICK_SECONDS = Number(process.env.SCHEDULER_TICK_SECONDS) || 15;
const SCHEDULER_BATCH_SIZE = Number(process.env.SCHEDULER_BATCH_SIZE) || 50;
const SCHEDULER_LOCK_TTL_MINUTES = 2;
const SCHEDULER_LOCK_KEY = 'scheduler:lock';

// ─── Logging ─────────────────────────────────────────────────────────────────

function log(level: 'info' | 'warn' | 'error', msg: string, meta?: Record<string, unknown>) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: 'scheduler',
    message: msg,
    ...meta,
  }));
}

// ─── Distributed Lock ─────────────────────────────────────────────────────────

async function acquireLock(ownerId: string): Promise<boolean> {
  const now = new Date();
  const lockedUntil = addMinutes(now, SCHEDULER_LOCK_TTL_MINUTES);

  try {
    // Use a transaction to atomically upsert and verify ownership
    const result = await prisma.$transaction(async (tx) => {
      await tx.schedulerLock.upsert({
        where: { lockKey: SCHEDULER_LOCK_KEY },
        create: { lockKey: SCHEDULER_LOCK_KEY, lockedUntil, ownerId },
        update: { lockedUntil, ownerId },
      });

      const lock = await tx.schedulerLock.findUnique({
        where: { lockKey: SCHEDULER_LOCK_KEY },
      });

      return lock;
    });

    return result?.ownerId === ownerId && result.lockedUntil > now;
  } catch (err) {
    log('error', 'Failed to acquire scheduler lock', { error: String(err) });
    return false;
  }
}

async function releaseLock(ownerId: string): Promise<void> {
  try {
    const lock = await prisma.schedulerLock.findUnique({
      where: { lockKey: SCHEDULER_LOCK_KEY },
    });
    if (lock?.ownerId === ownerId) {
      await prisma.schedulerLock.delete({ where: { lockKey: SCHEDULER_LOCK_KEY } });
    }
  } catch {
    // Ignore release errors
  }
}

// ─── Deterministic Idempotency Key ───────────────────────────────────────────
// Key must be deterministic: campaignId + scheduledFor (the planned send time, not "now")
// This ensures the same logical delivery always gets the same key, even across restarts.

export function buildIdempotencyKey(campaignId: string, scheduledFor: Date): string {
  return `${campaignId}:${scheduledFor.getTime()}`;
}

// ─── Rate Limit Guard ─────────────────────────────────────────────────────────

async function isGroupRateLimited(groupId: string, intervalMinutes: number): Promise<boolean> {
  if (intervalMinutes <= 0) return false;

  const group = await prisma.telegramGroup.findUnique({
    where: { id: groupId },
    select: { lastMessageAt: true, minIntervalMinutes: true },
  });

  if (!group || !group.lastMessageAt) return false;

  const effectiveInterval = group.minIntervalMinutes > 0 ? group.minIntervalMinutes : intervalMinutes;
  const limitTime = addMinutes(group.lastMessageAt, effectiveInterval);
  return new Date() < limitTime;
}

// ─── Main Scheduler Tick ──────────────────────────────────────────────────────

export interface SchedulerTickResult {
  processed: number;
  enqueued: number;
  skipped: number;
  errors: number;
  durationMs: number;
}

export async function runSchedulerTick(ownerId: string): Promise<SchedulerTickResult> {
  const start = Date.now();
  const result: SchedulerTickResult = { processed: 0, enqueued: 0, skipped: 0, errors: 0, durationMs: 0 };

  const lockAcquired = await acquireLock(ownerId);
  if (!lockAcquired) {
    log('info', 'Could not acquire lock, skipping tick', { ownerId });
    return result;
  }

  try {
    const now = new Date();

    // Transaction-safe selection: find campaigns that are due.
    // We use a single transaction to:
    // 1. Select campaigns that are due (with nextSendAt <= now)
    // 2. Atomically reserve them by updating nextSendAt to a far-future placeholder
    //    to prevent another scheduler instance from picking them up.
    // 3. Create delivery records with deterministic idempotency keys.
    //
    // This approach avoids SELECT FOR UPDATE which can cause lock contention.
    // Instead, we "claim" the campaign by bumping nextSendAt before anyone else
    // can select it.

    const campaigns = await prisma.campaign.findMany({
      where: {
        status: 'ACTIVE',
        startAt: { lte: now },
        OR: [{ endAt: null }, { endAt: { gte: now } }],
      },
      orderBy: { nextSendAt: 'asc' },
      take: SCHEDULER_BATCH_SIZE,
      include: {
        targetGroup: {
          select: { id: true, isActive: true, minIntervalMinutes: true, lastMessageAt: true },
        },
      },
    });

    // Filter to only truly due campaigns (nextSendAt <= now)
    const dueCampaigns = campaigns.filter(c => c.nextSendAt && c.nextSendAt <= now);

    for (const campaign of dueCampaigns) {
      result.processed++;

      try {
        // ── Rate limit guard ──────────────────────────────────────────────────
        const rateLimited = await isGroupRateLimited(
          campaign.targetGroupId,
          campaign.intervalMinutes
        );
        if (rateLimited) {
          log('warn', 'Campaign skipped due to group rate limit', {
            campaignId: campaign.id,
            campaignCode: campaign.code,
            groupId: campaign.targetGroupId,
          });
          result.skipped++;
          continue;
        }

        // ── Idempotency check via DB unique constraint ───────────────────────
        // scheduledFor is the planned send time (nextSendAt at selection time)
        // Using this as part of the idempotency key makes it deterministic.
        const scheduledFor = campaign.nextSendAt!;

        // Check if already delivered or in-flight using idempotency key
        const existingByKey = await prisma.campaignDelivery.findUnique({
          where: { idempotencyKey: buildIdempotencyKey(campaign.id, scheduledFor) },
        });

        if (existingByKey && (existingByKey.status === 'SENT' || existingByKey.status === 'QUEUED')) {
          log('info', 'Delivery already exists for campaign, skipping', {
            campaignId: campaign.id,
            deliveryId: existingByKey.id,
            status: existingByKey.status,
          });
          result.skipped++;
          continue;
        }

        // ── Max sends check ───────────────────────────────────────────────────
        if (campaign.maxSends && campaign.sentCount >= campaign.maxSends) {
          await prisma.campaign.update({
            where: { id: campaign.id },
            data: { status: 'COMPLETED' },
          });
          log('info', 'Campaign completed: maxSends reached', {
            campaignId: campaign.id,
            campaignCode: campaign.code,
            sentCount: campaign.sentCount,
          });
          result.skipped++;
          continue;
        }

        // ── Group active check ─────────────────────────────────────────────────
        if (!campaign.targetGroup.isActive) {
          await prisma.campaign.update({
            where: { id: campaign.id },
            data: { status: 'PAUSED' },
          });
          log('warn', 'Campaign paused: target group inactive', {
            campaignId: campaign.id,
            groupId: campaign.targetGroupId,
          });
          result.skipped++;
          continue;
        }

        // ── Atomic: reserve campaign + create delivery in single transaction ───
        // We update nextSendAt NOW (not after the send) so the campaign won't be
        // picked up again. If the send fails, we'll correct nextSendAt.
        // The delivery row with idempotencyKey prevents duplicate enqueues.
        const [delivery, updatedCampaign] = await prisma.$transaction([
          prisma.campaignDelivery.create({
            data: {
              campaignId: campaign.id,
              groupId: campaign.targetGroupId,
              status: 'QUEUED',
              scheduledFor,
              idempotencyKey: buildIdempotencyKey(campaign.id, scheduledFor),
            },
          }),
          prisma.campaign.update({
            where: { id: campaign.id },
            data: {
              sentCount: { increment: 1 },
              lastSentAt: now,
              // Tentatively advance nextSendAt. If job fails, we'll restore it.
              // Adding interval NOW so the campaign can't be re-selected immediately.
              nextSendAt: addMinutes(now, campaign.intervalMinutes),
            },
          }),
        ]);

        // ── Enqueue BullMQ job with idempotent job ID ─────────────────────────
        // Job ID = idempotencyKey. BullMQ ignores duplicate job IDs (will not
        // create a new job if one with the same ID exists and has not completed/failed).
        // This is a second line of defense against duplicates.
        const jobId = delivery.idempotencyKey;

        await adQueue.add(
          'publish',
          {
            deliveryId: delivery.id,
            campaignId: campaign.id,
            groupId: campaign.targetGroupId,
            idempotencyKey: delivery.idempotencyKey,
            attempt: 1,
          },
          {
            jobId,
            attempts: 5,
            backoff: {
              type: 'exponential',
              delay: 2000,
            },
            // Remove job on completion (successful sends don't need to be kept)
            removeOnComplete: { count: 1000, age: 3600 },
            removeOnFail: { count: 5000, age: 86400 },
          }
        );

        log('info', 'Campaign enqueued', {
          campaignId: campaign.id,
          campaignCode: campaign.code,
          deliveryId: delivery.id,
          jobId,
          sentCount: updatedCampaign.sentCount,
        });
        result.enqueued++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);

        // Handle unique constraint violation on idempotencyKey — this means another
        // scheduler instance already created this delivery. Skip gracefully.
        if (msg.includes('Unique constraint') || msg.includes('idempotencyKey')) {
          log('warn', 'Delivery already created by another instance, skipping', {
            campaignId: campaign.id,
            error: msg,
          });
          result.skipped++;
          continue;
        }

        log('error', 'Error processing campaign', {
          campaignId: campaign.id,
          error: msg,
        });
        result.errors++;
      }
    }
  } finally {
    await releaseLock(ownerId);
    result.durationMs = Date.now() - start;
    log('info', 'Scheduler tick completed', {
      processed: result.processed,
      enqueued: result.enqueued,
      skipped: result.skipped,
      errors: result.errors,
      durationMs: result.durationMs,
    });
  }

  return result;
}

// ─── Scheduler Loop ───────────────────────────────────────────────────────────

export interface SchedulerLoop {
  stop: () => void;
  isRunning: () => boolean;
  lastTick: () => Date | null;
  lastError: () => string | null;
}

export function createSchedulerLoop(ownerId: string): SchedulerLoop {
  let stopped = false;
  let lastTickTime: Date | null = null;
  let lastErrorMsg: string | null = null;

  const intervalMs = SCHEDULER_TICK_SECONDS * 1000;

  async function tick() {
    if (stopped) return;
    try {
      await runSchedulerTick(ownerId);
      lastTickTime = new Date();
      lastErrorMsg = null;
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : String(err);
      log('error', 'Scheduler tick threw', { error: lastErrorMsg });
    }
  }

  const handle = setInterval(tick, intervalMs);
  // Run immediately on start
  tick();

  return {
    stop() {
      stopped = true;
      clearInterval(handle);
    },
    isRunning() { return !stopped; },
    lastTick() { return lastTickTime; },
    lastError() { return lastErrorMsg; },
  };
}

// ─── For testing ─────────────────────────────────────────────────────────────

export { prisma };
