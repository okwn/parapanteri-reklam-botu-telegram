import { Context } from 'telegraf';
export async function campaignsCommand(ctx: Context) {
  const prisma = (ctx as any).prisma;
  const campaigns = await prisma.campaign.findMany({
    where: { status: { in: ['ACTIVE', 'PAUSED'] } },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });
  if (campaigns.length === 0) {
    await ctx.reply('No active campaigns.');
    return;
  }
  const lines = campaigns.map((c: any) =>
    `• *${c.name}*\n  Code: \`${c.code}\`\n  Status: ${c.status}\n  Sent: ${c.sentCount}/${c.maxSends || '∞'}`
  );
  await ctx.reply('*Active Campaigns:*\n\n' + lines.join('\n\n'), { parse_mode: 'Markdown' });
}
