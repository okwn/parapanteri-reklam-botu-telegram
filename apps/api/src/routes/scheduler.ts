import { FastifyInstance } from 'fastify';
import IORedis from 'ioredis';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6382/0';

async function getRedisClient() {
  const redis = new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
  return redis;
}

export async function schedulerRouter(fastify: FastifyInstance) {
  fastify.get('/status', async () => {
    const redis = await getRedisClient();
    try {
      const [redisPing, lockKeys, queueMeta] = await Promise.all([
        redis.ping().catch(() => 'disconnected'),
        redis.keys('bullmq:campaign-publish:*').catch(() => [] as string[]),
        redis.hgetall('bullmq:campaign-publish:meta').catch(() => ({})),
      ]);

      const locks = await prisma.schedulerLock.findMany({
        where: { lockedUntil: { gt: new Date() } },
      });

      const now = new Date();
      const dueCampaigns = await prisma.campaign.count({
        where: {
          status: 'ACTIVE',
          nextSendAt: { lte: now },
          startAt: { lte: now },
          OR: [{ endAt: null }, { endAt: { gte: now } }],
        },
      });

      const activeCount = await prisma.campaignDelivery.count({
        where: { status: 'QUEUED' },
      });

      return {
        redis: redisPing === 'PONG' ? 'connected' : 'disconnected',
        locks,
        dueCampaigns,
        queuedDeliveries: activeCount,
        queueDepth: lockKeys.length,
        queueMeta,
        timestamp: new Date().toISOString(),
      };
    } finally {
      await redis.quit();
    }
  });

  fastify.get('/campaigns', async (request) => {
    const query = request.query as { status?: string; limit?: string };
    const status = query.status as string | undefined;
    const limit = Number(query.limit) || 20;

    const where = status ? { status: status as any } : {};
    const campaigns = await prisma.campaign.findMany({
      where,
      take: limit,
      orderBy: { nextSendAt: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        sentCount: true,
        maxSends: true,
        nextSendAt: true,
        startAt: true,
        endAt: true,
        intervalMinutes: true,
        targetGroup: { select: { id: true, title: true, chatId: true } },
      },
    });

    return { data: campaigns, timestamp: new Date().toISOString() };
  });
}