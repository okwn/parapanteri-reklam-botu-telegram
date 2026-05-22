import { Context } from 'telegraf';
export async function pauseCommand(ctx: Context) {
  const prisma = (ctx as any).prisma;
  const args = ctx.message && 'text' in ctx.message ? ctx.message.text.split(' ') : [];
  const code = args[1];
  if (!code) {
    await ctx.reply('Usage: /pause <campaign_code>');
    return;
  }
  const campaign = await prisma.campaign.findUnique({ where: { code } });
  if (!campaign) {
    await ctx.reply(`Campaign \`${code}\` not found.`);
    return;
  }
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'PAUSED' } });
  await ctx.reply(`✅ Campaign *${campaign.name}* paused.`, { parse_mode: 'Markdown' });
}
