import { FastifyInstance } from 'fastify';
import IORedis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6382/0';

async function getRedisClient() {
  return new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
}

export async function queueRouter(fastify: FastifyInstance) {
  fastify.get('/status', async () => {
    const redis = await getRedisClient();
    try {
      // BullMQ stores job counts in Redis hashes
      const [waiting, active, failed, completed, delayed] = await Promise.all([
        redis.get('bullmq:campaign-publish:waiting').catch(() => null),
        redis.get('bullmq:campaign-publish:active').catch(() => null),
        redis.get('bullmq:campaign-publish:failed').catch(() => null),
        redis.get('bullmq:campaign-publish:completed').catch(() => null),
        redis.get('bullmq:campaign-publish:delayed').catch(() => null),
      ]);

      const meta = await redis.hgetall('bullmq:campaign-publish:meta').catch(() => ({}));

      return {
        queue: 'campaign-publish',
        counts: {
          waiting: Number(waiting) || 0,
          active: Number(active) || 0,
          failed: Number(failed) || 0,
          completed: Number(completed) || 0,
          delayed: Number(delayed) || 0,
        },
        meta,
        redisConnected: (await redis.ping()) === 'PONG',
        timestamp: new Date().toISOString(),
      };
    } finally {
      await redis.quit();
    }
  });

  fastify.get('/failed', async () => {
    const redis = await getRedisClient();
    try {
      const failedIds = await redis.zrange('bullmq:campaign-publish:failed', 0, 99);
      return {
        queue: 'campaign-publish',
        failedCount: failedIds.length,
        recentFailedJobIds: failedIds.slice(0, 20),
        timestamp: new Date().toISOString(),
      };
    } finally {
      await redis.quit();
    }
  });
}
