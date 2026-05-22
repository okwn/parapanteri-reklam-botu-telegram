import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createGroupSchema, updateGroupSchema, groupQuerySchema } from '@ppreklambildiri/shared';

interface Params { id: string; }
interface Query { page?: string; limit?: string; isActive?: string; search?: string; }

export async function groupsRouter(fastify: FastifyInstance) {

  fastify.get('/', async (request: FastifyRequest<{ Querystring: Query }>, reply: FastifyReply) => {
    const query = groupQuerySchema.parse(request.query);
    const { page, limit, isActive, search } = query;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (isActive !== undefined) where.isActive = isActive;
    if (search) where.title = { contains: search, mode: 'insensitive' };

    const [groups, total] = await Promise.all([
      fastify.prisma.telegramGroup.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      fastify.prisma.telegramGroup.count({ where }),
    ]);

    return reply.send({
      data: groups,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  });

  fastify.get<{ Params: Params }>('/:id', async (request, reply) => {
    const group = await fastify.prisma.telegramGroup.findUnique({
      where: { id: request.params.id },
    });
    if (!group) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Group not found' } });
    }
    return reply.send({ data: group });
  });

  fastify.post('/', async (request: FastifyRequest, reply: FastifyReply) => {
    const data = createGroupSchema.parse(request.body);
    const group = await fastify.prisma.telegramGroup.create({
      data: {
        chatId: data.chatId,
        title: data.title,
        username: data.username,
        type: data.type,
      },
    });
    return reply.status(201).send({ data: group });
  });

  fastify.patch<{ Params: Params }>('/:id', async (request: FastifyRequest<{ Params: Params }>, reply: FastifyReply) => {
    const data = updateGroupSchema.parse(request.body);
    const group = await fastify.prisma.telegramGroup.update({
      where: { id: request.params.id },
      data,
    });
    return reply.send({ data: group });
  });

  fastify.delete<{ Params: Params }>('/:id', async (request, reply) => {
    await fastify.prisma.telegramGroup.delete({ where: { id: request.params.id } });
    return reply.status(204).send();
  });
}
