import { Context } from 'telegraf';
export async function statusCommand(ctx: Context) {
  const prisma = (ctx as any).prisma;
  const [activeCampaigns, totalDeliveries, groups] = await Promise.all([
    prisma.campaign.count({ where: { status: 'ACTIVE' } }),
    prisma.campaignDelivery.count(),
    prisma.telegramGroup.count({ where: { isActive: true } }),
  ]);
  await ctx.reply(
    '*Bot Status*\n\n' +
    `Active Campaigns: ${activeCampaigns}\n` +
    `Total Deliveries: ${totalDeliveries}\n` +
    `Registered Groups: ${groups}\n` +
    `Worker: ✅ Running`,
    { parse_mode: 'Markdown' }
  );
}
