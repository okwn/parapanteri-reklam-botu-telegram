import { Context } from 'telegraf';
export async function startCommand(ctx: Context) {
  await ctx.reply(
    '📢 *PReklamBildiri*\n\n' +
    'Telegram ad publishing bot. Admin-only.\n\n' +
    'Use /help for available commands.',
    { parse_mode: 'Markdown' }
  );
}
