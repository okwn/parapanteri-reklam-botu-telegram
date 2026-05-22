import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

interface Params {
  id: string;
}

interface Query {
  page?: string;
  limit?: string;
  campaignId?: string;
  status?: string;
}

export async function postsRouter(fastify: FastifyInstance) {
  // List all posts
  fastify.get('/', async (request: FastifyRequest<{ Querystring: Query }>, reply: FastifyReply) => {
    const page = Number(request.query.page) || 1;
    const limit = Number(request.query.limit) || 20;
    const skip = (page - 1) * limit;
    const where: any = {};
    if (request.query.campaignId) where.campaignId = request.query.campaignId;
    if (request.query.status) where.status = request.query.status;

    const [posts, total] = await Promise.all([
      fastify.prisma.campaignDelivery.findMany({
        where,
        include: { campaign: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      fastify.prisma.campaignDelivery.count({ where }),
    ]);

    return reply.send({
      data: posts,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  });

  // Get single post
  fastify.get<{ Params: Params }>('/:id', async (request: FastifyRequest<{ Params: Params }>, reply: FastifyReply) => {
    const post = await fastify.prisma.campaignDelivery.findUnique({
      where: { id: request.params.id },
      include: { campaign: true },
    });

    if (!post) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Post not found' } });
    }

    return reply.send({ data: post });
  });

  // Retry failed post
  fastify.post<{ Params: Params }>('/:id/retry', async (request: FastifyRequest<{ Params: Params }>, reply: FastifyReply) => {
    const post = await fastify.prisma.campaignDelivery.update({
      where: { id: request.params.id },
      data: { status: 'QUEUED', errorMessage: null },
    });

    return reply.send({ data: post });
  });

  // Cancel post
  fastify.post<{ Params: Params }>('/:id/cancel', async (request: FastifyRequest<{ Params: Params }>, reply: FastifyReply) => {
    const post = await fastify.prisma.campaignDelivery.update({
      where: { id: request.params.id },
      data: { status: 'SKIPPED' },
    });

    return reply.send({ data: post });
  });
}