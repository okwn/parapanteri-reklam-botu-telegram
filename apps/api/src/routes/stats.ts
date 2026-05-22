import { FastifyInstance } from 'fastify';

export async function statsRouter(fastify: FastifyInstance) {
  fastify.get('/', async () => {
    const [
      totalCampaigns,
      activeCampaigns,
      totalDeliveries,
      sentDeliveries,
      failedDeliveries,
      totalGroups,
      activeGroups,
    ] = await Promise.all([
      fastify.prisma.campaign.count(),
      fastify.prisma.campaign.count({ where: { status: 'ACTIVE' } }),
      fastify.prisma.campaignDelivery.count(),
      fastify.prisma.campaignDelivery.count({ where: { status: 'SENT' } }),
      fastify.prisma.campaignDelivery.count({ where: { status: 'FAILED' } }),
      fastify.prisma.telegramGroup.count(),
      fastify.prisma.telegramGroup.count({ where: { isActive: true } }),
    ]);

    return {
      data: {
        campaigns: { total: totalCampaigns, active: activeCampaigns },
        deliveries: { total: totalDeliveries, sent: sentDeliveries, failed: failedDeliveries },
        groups: { total: totalGroups, active: activeGroups },
      },
    };
  });
}