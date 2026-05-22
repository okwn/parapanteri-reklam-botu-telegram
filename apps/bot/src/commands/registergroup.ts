import { Context } from 'telegraf';
import { checkSuperadmin } from '../services/auth.js';
export async function registergroupCommand(ctx: Context) {
  if (!await checkSuperadmin(ctx)) {
    await ctx.reply('⛔ Superadmin only.');
    return;
  }
  const prisma = (ctx as any).prisma;
  const chat = ctx.chat;
  if (!chat || chat.type === 'private') {
    await ctx.reply('This command must be used in a group.');
    return;
  }
  const chatId = String(chat.id);
  const title = chat.title || 'Unknown';
  const username = 'username' in chat ? (chat as any).username : null;
  const type = chat.type === 'channel' ? 'CHANNEL' : chat.type === 'supergroup' ? 'SUPERGROUP' : 'GROUP';

  await prisma.telegramGroup.upsert({
    where: { chatId },
    create: { chatId, title, username, type },
    update: { title, username, type, lastSeenAt: new Date() },
  });

  try {
    const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
    const botId = botToken.split(':')[0];
    const permissions = await ctx.telegram.getChatMember(chatId, Number(botId));
    const member = permissions as any;
    const canSend = member.can_send_messages ?? false;
    await ctx.reply(
      `✅ Group registered.\n\n` +
      `Title: ${title}\n` +
      `Type: ${type}\n` +
      `Send Permission: ${canSend ? '✅ Yes' : '❌ No — Bot cannot send messages!'}`
    );
  } catch {
    await ctx.reply(`✅ Group registered.\n\n⚠️ Could not verify send permission.`);
  }
}
