import { Context } from 'telegraf';
export async function groupsCommand(ctx: Context) {
  const prisma = (ctx as any).prisma;
  const groups = await prisma.telegramGroup.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  if (groups.length === 0) {
    await ctx.reply('No registered groups found.');
    return;
  }
  const lines = groups.map((g: any) =>
    `• *${g.title}* (${g.type})\n  ID: \`${g.chatId}\`\n  Active: ${g.isActive ? '✅' : '❌'}`
  );
  await ctx.reply('*Registered Groups:*\n\n' + lines.join('\n\n'), { parse_mode: 'Markdown' });
}
