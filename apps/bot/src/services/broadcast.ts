import { Context } from 'telegraf';

export async function broadcastHandler(ctx: Context) {
  // This is a placeholder - actual broadcasting is done by the worker
  // The worker uses the Telegram API directly to send messages
  await ctx.reply(
    'Broadcast functionality is handled by the worker service.\n' +
    'Use the admin dashboard to create and manage campaigns.'
  );
}

export async function sendToGroup(botToken: string, chatId: string, message: string): Promise<string> {
  const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: message,
      parse_mode: 'HTML',
    }),
  });

  const data = await response.json() as { ok: boolean; result?: { message_id: number }; description?: string };
  if (!data.ok) {
    throw new Error(data.description || 'Failed to send message');
  }

  return String(data.result?.message_id);
}