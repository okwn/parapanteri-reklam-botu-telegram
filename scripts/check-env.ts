/**
 * Environment validation — ppreklambildiri
 * Run with: npx tsx scripts/check-env.ts
 * Checks that all required environment variables are present and valid.
 */

import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4201),
  WORKER_PORT: z.coerce.number().int().positive().default(4203),
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid PostgreSQL connection string'),
  REDIS_URL: z.string().url('REDIS_URL must be a valid Redis connection string'),
  TELEGRAM_BOT_TOKEN: z.string().min(1, 'TELEGRAM_BOT_TOKEN is required'),
  JWT_SECRET: z.string().min(20, 'JWT_SECRET must be at least 20 characters in production'),
  CORS_ORIGIN: z.string().optional(),
  TEST_CHAT_ID: z.string().optional(),
  ADMIN_TELEGRAM_IDS: z.string().optional(),
  SCHEDULER_TICK_SECONDS: z.coerce.number().int().positive().optional(),
  SCHEDULER_BATCH_SIZE: z.coerce.number().int().positive().optional(),
  PUBLISH_CONCURRENCY: z.coerce.number().int().positive().optional(),
});

type Env = z.infer<typeof schema>;

function getEnv(): Env {
  const env = {
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT,
    WORKER_PORT: process.env.WORKER_PORT,
    DATABASE_URL: process.env.DATABASE_URL,
    REDIS_URL: process.env.REDIS_URL,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    JWT_SECRET: process.env.JWT_SECRET,
    CORS_ORIGIN: process.env.CORS_ORIGIN,
    TEST_CHAT_ID: process.env.TEST_CHAT_ID,
    ADMIN_TELEGRAM_IDS: process.env.ADMIN_TELEGRAM_IDS,
    SCHEDULER_TICK_SECONDS: process.env.SCHEDULER_TICK_SECONDS,
    SCHEDULER_BATCH_SIZE: process.env.SCHEDULER_BATCH_SIZE,
    PUBLISH_CONCURRENCY: process.env.PUBLISH_CONCURRENCY,
  };
  return schema.parse(env);
}

function check() {
  const results: { key: string; ok: boolean; message: string }[] = [];

  try {
    const env = getEnv();

    const checks: [string, boolean, string][] = [
      ['NODE_ENV', env.NODE_ENV !== undefined, `NODE_ENV=${env.NODE_ENV}`],
      ['PORT', env.PORT !== undefined, `PORT=${env.PORT}`],
      ['WORKER_PORT', env.WORKER_PORT !== undefined, `WORKER_PORT=${env.WORKER_PORT}`],
      ['DATABASE_URL', !!env.DATABASE_URL, env.DATABASE_URL ? '✓ set' : '✗ missing'],
      ['REDIS_URL', !!env.REDIS_URL, env.REDIS_URL ? '✓ set' : '✗ missing'],
      ['TELEGRAM_BOT_TOKEN', !!env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_BOT_TOKEN ? '✓ set' : '✗ missing'],
      ['JWT_SECRET', !!env.JWT_SECRET, env.JWT_SECRET
        ? env.JWT_SECRET.length >= 20 ? '✓ sufficient length' : '⚠ too short (<20 chars)'
        : '✗ missing'],
      ['CORS_ORIGIN', true, env.CORS_ORIGIN ? `✓ ${env.CORS_ORIGIN}` : '⚠ not set (defaults to localhost:3100)'],
      ['TEST_CHAT_ID', true, env.TEST_CHAT_ID ? `✓ ${env.TEST_CHAT_ID}` : '⚠ not set (test-send disabled)'],
      ['ADMIN_TELEGRAM_IDS', true, env.ADMIN_TELEGRAM_IDS ? `✓ set (${env.ADMIN_TELEGRAM_IDS.split(',').length} ID(s))` : '⚠ not set'],
      ['SCHEDULER_TICK_SECONDS', true, env.SCHEDULER_TICK_SECONDS ? `✓ ${env.SCHEDULER_TICK_SECONDS}s` : '⚠ not set (defaults to 15s)'],
      ['SCHEDULER_BATCH_SIZE', true, env.SCHEDULER_BATCH_SIZE ? `✓ ${env.SCHEDULER_BATCH_SIZE}` : '⚠ not set (defaults to 50)'],
      ['PUBLISH_CONCURRENCY', true, env.PUBLISH_CONCURRENCY ? `✓ ${env.PUBLISH_CONCURRENCY}` : '⚠ not set (defaults to 5)'],
    ];

    for (const [key, ok, message] of checks) {
      results.push({ key, ok, message });
    }

    console.log('\n=== ppreklambildiri — Environment Check ===\n');
    for (const { key, ok, message } of results) {
      console.log(`  [${ok ? '✓' : '✗'}] ${key}: ${message}`);
    }

    const errors = results.filter(r => r.message.startsWith('✗'));
    if (errors.length > 0) {
      console.log(`\n  ❌ ${errors.length} required variable(s) missing. Fix before deploying.`);
      process.exit(1);
    } else {
      const warnings = results.filter(r => r.message.startsWith('⚠'));
      if (warnings.length > 0) {
        console.log(`\n  ⚠ ${warnings.length} warning(s) — review above.`);
      } else {
        console.log('\n  ✅ All checks passed.');
      }
    }
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      console.error('\n=== Environment Validation Failed ===');
      for (const issue of err.issues) {
        console.error(`  ✗ ${issue.path.join('.')}: ${issue.message}`);
      }
      console.error('\n  ❌ Missing or invalid required environment variables.');
      process.exit(1);
    }
    throw err;
  }
}

check();