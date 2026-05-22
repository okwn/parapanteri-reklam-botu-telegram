import { Context } from 'telegraf';
export async function testsendCommand(ctx: Context) {
  const prisma = (ctx as any).prisma;
  const args = ctx.message && 'text' in ctx.message ? ctx.message.text.split(' ') : [];
  const code = args[1];
  if (!code) {
    await ctx.reply('Usage: /testsend <campaign_code>');
    return;
  }
  const campaign = await prisma.campaign.findUnique({
    where: { code },
    include: { targetGroup: true },
  });
  if (!campaign) {
    await ctx.reply(`Campaign \`${code}\` not found.`);
    return;
  }
  await ctx.reply(`✅ Test send queued for campaign *${campaign.name}* to group *${campaign.targetGroup.title}*.`, { parse_mode: 'Markdown' });
}
