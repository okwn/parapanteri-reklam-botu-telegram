import Fastify from 'fastify';
import IORedis from 'ioredis';
import { PrismaClient } from '@prisma/client';
import { Worker } from 'bullmq';
import { createSchedulerLoop, redisConnection, adQueue } from './scheduler.js';
import { processPublishJob } from './jobs/publish.js';

const prisma = new PrismaClient();

const workerId = `worker-${process.pid}-${Date.now()}`;
const PUBLISH_CONCURRENCY = Number(process.env.PUBLISH_CONCURRENCY) || 5;

// ─── Structured Logging ─────────────────────────────────────────────────────

function log(level: 'info' | 'warn' | 'error', msg: string, meta?: Record<string, unknown>) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: 'worker',
    workerId,
    message: msg,
    ...meta,
  }));
}

// ─── BullMQ Worker ───────────────────────────────────────────────────────────

export const worker = new Worker(
  'campaign-publish',
  async (job) => {
    await processPublishJob(job);
  },
  {
    connection: redisConnection,
    concurrency: PUBLISH_CONCURRENCY,
  }
);

// ─── Worker Events ───────────────────────────────────────────────────────────

worker.on('active', (job) => {
  log('info', 'Job activated', {
    jobId: job.id,
    campaignId: job.data.campaignId,
    attempt: job.attemptsMade + 1,
  });
});

worker.on('completed', (job) => {
  log('info', 'Job completed', {
    jobId: job.id,
    campaignId: job.data.campaignId,
    duration: job.finishedOn && job.processedOn ? job.finishedOn - job.processedOn : undefined,
  });
});

worker.on('failed', async (job, err) => {
  log('error', 'Job failed', {
    jobId: job?.id,
    campaignId: job?.data.campaignId,
    attempt: job?.attemptsMade ?? 0,
    error: err.message,
  });
});

worker.on('error', (err) => {
  log('error', 'Worker error', { error: err.message });
});

worker.on('closed', () => {
  log('info', 'Worker closed');
});

// ─── Scheduler Loop ─────────────────────────────────────────────────────────

const scheduler = createSchedulerLoop(workerId);

log('info', 'Worker starting', {
  workerId,
  concurrency: PUBLISH_CONCURRENCY,
  schedulerTickSeconds: Number(process.env.SCHEDULER_TICK_SECONDS) || 15,
  batchSize: Number(process.env.SCHEDULER_BATCH_SIZE) || 50,
});

// ─── Health Server ───────────────────────────────────────────────────────────

const fastify = Fastify({ logger: false });

fastify.get('/health', async () => ({
  status: 'ok',
  timestamp: new Date().toISOString(),
  worker: 'running',
  queue: 'campaign-publish',
}));

// GET /api/scheduler/status
fastify.get('/api/scheduler/status', async () => {
  const [queueCounts, locks] = await Promise.all([
    adQueue.getJobCounts(),
    prisma.schedulerLock.findMany({ where: { lockedUntil: { gt: new Date() } } }),
  ]);

  const now = new Date();
  const dueCampaigns = await prisma.campaign.count({
    where: {
      status: 'ACTIVE',
      nextSendAt: { lte: now },
      startAt: { lte: now },
      OR: [{ endAt: null }, { endAt: { gte: now } }],
    },
  });

  return {
    workerId,
    schedulerRunning: scheduler.isRunning(),
    lastTick: scheduler.lastTick()?.toISOString() ?? null,
    lastError: scheduler.lastError(),
    locks,
    queue: {
      name: 'campaign-publish',
      waiting: Number(queueCounts.waiting) || 0,
      active: Number(queueCounts.active) || 0,
      failed: Number(queueCounts.failed) || 0,
      completed: Number(queueCounts.completed) || 0,
    },
    dueCampaigns,
    redisConnected: (await redisConnection.ping()) === 'PONG',
  };
});

// GET /api/queue/status
fastify.get('/api/queue/status', async () => {
  const counts = await adQueue.getJobCounts();
  const meta = await redisConnection.hgetall('bullmq:campaign-publish:meta');

  return {
    queue: 'campaign-publish',
    counts: {
      waiting: Number(counts.waiting) || 0,
      active: Number(counts.active) || 0,
      failed: Number(counts.failed) || 0,
      completed: Number(counts.completed) || 0,
      delayed: Number(counts.delayed) || 0,
    },
    meta,
    timestamp: new Date().toISOString(),
  };
});

const WORKER_PORT = Number(process.env.WORKER_PORT) || 4203;
fastify.listen({ port: WORKER_PORT, host: '0.0.0.0' }).then(() => {
  log('info', `Health server listening on port ${WORKER_PORT}`);
}).catch((err) => {
  log('error', 'Failed to start health server', { error: String(err) });
});

// ─── Graceful Shutdown ────────────────────────────────────────────────────────

async function shutdown() {
  log('info', 'Shutting down worker...');
  scheduler.stop();
  await worker.close();
  await prisma.$disconnect();
  await redisConnection.quit();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);