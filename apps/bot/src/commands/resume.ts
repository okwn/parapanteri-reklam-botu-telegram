import { Context } from 'telegraf';
export async function resumeCommand(ctx: Context) {
  const prisma = (ctx as any).prisma;
  const args = ctx.message && 'text' in ctx.message ? ctx.message.text.split(' ') : [];
  const code = args[1];
  if (!code) {
    await ctx.reply('Usage: /resume <campaign_code>');
    return;
  }
  const campaign = await prisma.campaign.findUnique({ where: { code } });
  if (!campaign) {
    await ctx.reply(`Campaign \`${code}\` not found.`);
    return;
  }
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: 'ACTIVE' } });
  await ctx.reply(`✅ Campaign *${campaign.name}* resumed.`, { parse_mode: 'Markdown' });
}
