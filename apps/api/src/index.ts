import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { PrismaClient } from '@prisma/client';
import { healthRouter } from './routes/health.js';
import { groupsRouter } from './routes/groups.js';
import { campaignsRouter } from './routes/campaigns.js';
import { statsRouter } from './routes/stats.js';
import { schedulerRouter } from './routes/scheduler.js';
import { queueRouter } from './routes/queue.js';

const prisma = new PrismaClient();

export async function buildApp() {
  const fastify = Fastify({ logger: true });

  await fastify.register(cors, {
    origin: process.env.CORS_ORIGIN || 'http://localhost:3100',
    credentials: true,
  });

  await fastify.register(jwt, {
    secret: process.env.JWT_SECRET || 'dev-secret-key-change-in-production',
  });

  fastify.decorate('prisma', prisma);

  await fastify.register(healthRouter, { prefix: '/health' });
  await fastify.register(groupsRouter, { prefix: '/api/groups' });
  await fastify.register(campaignsRouter, { prefix: '/api/campaigns' });
  await fastify.register(statsRouter, { prefix: '/api/stats' });
  await fastify.register(schedulerRouter, { prefix: '/api/scheduler' });
  await fastify.register(queueRouter, { prefix: '/api/queue' });

  fastify.get('/', async () => ({ name: 'ppreklambildiri API', version: '1.0.0' }));

  return fastify;
}

const PORT = Number(process.env.PORT) || 8100;

buildApp().then(async (fastify) => {
  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  fastify.log.info(`Server running on port ${PORT}`);
}).catch((err) => {
  console.error(err);
  process.exit(1);
});

process.on('SIGTERM', async () => {
  // fastify is closed via buildApp's returned instance
  await prisma.$disconnect();
});

export { prisma };