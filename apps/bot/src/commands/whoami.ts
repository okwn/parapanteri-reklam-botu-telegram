import { Context } from 'telegraf';
import { checkAdmin, checkSuperadmin } from '../services/auth.js';
export async function whoamiCommand(ctx: Context) {
  if (!ctx.from) return;
  const isAdmin = await checkAdmin(ctx);
  const isSuperadmin = await checkSuperadmin(ctx);
  await ctx.reply(
    `*Your Info*\n\n` +
    `Name: ${ctx.from.first_name}\n` +
    `Telegram ID: \`${ctx.from.id}\`\n` +
    `Superadmin: ${isSuperadmin ? '✅ Yes' : '❌ No'}\n` +
    `Admin: ${isAdmin ? '✅ Yes' : '❌ No'}`,
    { parse_mode: 'Markdown' }
  );
}
