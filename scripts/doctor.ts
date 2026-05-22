/**
 * Doctor script — ppreklambildiri
 * Run with: npx tsx scripts/doctor.ts
 *
 * Performs a full runtime health check:
 * - Database connection + required tables
 * - Redis connection
 * - Bot token presence + Telegram API reachability
 * - Worker queue connection (BullMQ)
 * - Scheduler config
 * - Dashboard origin
 * - Test chat ID (if configured)
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type Check = { name: string; ok: boolean; message: string; fatal?: boolean };
const checks: Check[] = [];

async function check(label: string, fn: () => Promise<{ ok: boolean; message: string; fatal?: boolean }>) {
  try {
    const result = await fn();
    checks.push({ name: label, ...result });
  } catch (err: any) {
    checks.push({ name: label, ok: false, message: `Exception: ${err.message}`, fatal: true });
  }
}

async function main() {
  console.log('\n=== ppreklambildiri Doctor ===\n');

  // ── 1. Database ──────────────────────────────────────────────────────────────
  await check('Database connection', async () => {
    await prisma.$connect();
    return { ok: true, message: 'Connected to PostgreSQL' };
  });

  await check('Required tables', async () => {
    const models = ['User', 'TelegramGroup', 'Campaign', 'CampaignDelivery', 'SchedulerLock', 'AppSetting'];
    const modelMap: Record<string, string> = {
      User: 'user', TelegramGroup: 'telegramGroup', Campaign: 'campaign',
      CampaignDelivery: 'campaignDelivery', SchedulerLock: 'schedulerLock', AppSetting: 'appSetting',
    };
    for (const model of models) {
      const property = modelMap[model];
      try {
        await (prisma as any)[property]?.count?.();
      } catch {
        return { ok: false, message: `Model '${model}' not accessible`, fatal: true };
      }
    }
    return { ok: true, message: `All ${models.length} required models accessible` };
  });

  // ── 2. Redis ─────────────────────────────────────────────────────────────────
  await check('Redis connection', async () => {
    const { default: Redis } = await import('ioredis');
    const url = process.env.REDIS_URL || `redis://localhost:${process.env.REDIS_PORT || 6382}/0`;
    const client = new Redis(url, { maxRetriesPerRequest: null });
    const pong = await client.ping();
    await client.quit();
    if (pong !== 'PONG') throw new Error(`Unexpected ping response: ${pong}`);
    return { ok: true, message: 'Redis responded PONG' };
  });

  // ── 3. BullMQ Queue ───────────────────────────────────────────────────────────
  await check('BullMQ worker queue', async () => {
    const { default: Redis } = await import('ioredis');
    const url = process.env.REDIS_URL || `redis://localhost:${process.env.REDIS_PORT || 6382}/0`;
    const client = new Redis(url, { maxRetriesPerRequest: null });
    const queueInfo = await client.hgetall('bullmq:campaign-publish:meta');
    await client.quit();
    return {
      ok: true,
      message: queueInfo?.['@name']
        ? `Queue 'campaign-publish' exists (meta keys: ${Object.keys(queueInfo).length})`
        : `Queue 'campaign-publish' not yet initialized (first worker start will create it)`,
    };
  });

  // ── 4. Telegram ───────────────────────────────────────────────────────────────
  await check('Telegram bot token', async () => {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) return { ok: false, message: 'TELEGRAM_BOT_TOKEN not set', fatal: true };
    return { ok: true, message: `Token present (${token.slice(0, 6)}...${token.slice(-4)})` };
  });

  await check('Telegram API reachable', async () => {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) return { ok: false, message: 'Skipped — no token' };
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, { method: 'GET', signal: AbortSignal.timeout(5000) });
      const json = await res.json() as { ok: boolean; result?: { username?: string } };
      if (!json.ok) return { ok: false, message: `getMe failed: ${json.description}`, fatal: true };
      return { ok: true, message: `Bot @${json.result?.username} is accessible` };
    } catch (err: any) {
      return { ok: false, message: `Cannot reach Telegram API: ${err.message}`, fatal: true };
    }
  });

  // ── 5. Scheduler config ──────────────────────────────────────────────────────
  await check('Scheduler config', async () => {
    const tick = process.env.SCHEDULER_TICK_SECONDS;
    const batch = process.env.SCHEDULER_BATCH_SIZE;
    const concurrency = process.env.PUBLISH_CONCURRENCY;
    return {
      ok: true,
      message: [
        tick ? `tick=${tick}s` : 'tick=15s (default)',
        batch ? `batch=${batch}` : 'batch=50 (default)',
        concurrency ? `concurrency=${concurrency}` : 'concurrency=5 (default)',
      ].join(', '),
    };
  });

  // ── 6. CORS / Dashboard ───────────────────────────────────────────────────────
  await check('Dashboard CORS origin', async () => {
    const origin = process.env.CORS_ORIGIN;
    if (!origin) return { ok: false, message: 'CORS_ORIGIN not set — dashboard auth may fail in production', fatal: false };
    if (origin === '*') return { ok: false, message: 'CORS_ORIGIN=* is insecure for production', fatal: true };
    return { ok: true, message: `CORS_ORIGIN=${origin}` };
  });

  // ── 7. TEST_CHAT_ID ───────────────────────────────────────────────────────────
  await check('TEST_CHAT_ID', async () => {
    const chatId = process.env.TEST_CHAT_ID;
    if (!chatId) return { ok: true, message: 'Not set (test-send requires manual chatId in request body)' };
    return { ok: true, message: `Set to ${chatId}` };
  });

  // ── 8. Admin presence ────────────────────────────────────────────────────────
  await check('Admin user present', async () => {
    const user = await prisma.user.findFirst({ where: { role: { in: ['ADMIN', 'SUPERADMIN'] } } });
    if (!user) return { ok: false, message: 'No admin/superadmin user found. Run: pnpm db:seed', fatal: true };
    return { ok: true, message: `User ${user.email} (${user.role})` };
  });

  // ── 9. Config validation ─────────────────────────────────────────────────────
  await check('Environment variables', async () => {
    const required = ['DATABASE_URL', 'REDIS_URL', 'TELEGRAM_BOT_TOKEN', 'JWT_SECRET'];
    const missing = required.filter(k => !process.env[k]);
    if (missing.length > 0) return { ok: false, message: `Missing: ${missing.join(', ')}`, fatal: true };
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 20) {
      return { ok: false, message: 'JWT_SECRET too short (<20 chars)', fatal: true };
    }
    return { ok: true, message: 'All required env vars present' };
  });

  // ── Summary ─────────────────────────────────────────────────────────────────
  console.log('Checks:');
  for (const c of checks) {
    console.log(`  [${c.ok ? '✓' : '✗'}] ${c.name}: ${c.message}`);
  }

  const fatal = checks.filter(c => !c.ok && c.fatal);
  const warnings = checks.filter(c => !c.ok && !c.fatal);

  console.log('');
  if (fatal.length > 0) {
    console.log(`  ❌ ${fatal.length} FATAL issue(s) — fix before deploying.`);
    process.exit(1);
  } else if (warnings.length > 0) {
    console.log(`  ⚠  ${warnings.length} warning(s) — review above.`);
    console.log('  ✅ System is deployable but address warnings first.');
  } else {
    console.log('  ✅ All checks passed. System is healthy.');
  }

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('Doctor crashed:', err);
  await prisma.$disconnect();
  process.exit(1);
});