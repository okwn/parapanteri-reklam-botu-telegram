import { Context } from 'telegraf';
export async function helpCommand(ctx: Context) {
  await ctx.reply(
    '*Available Commands:*\n\n' +
    '`/start` - Welcome message\n' +
    '`/help` - This help\n' +
    '`/whoami` - Your info & auth status\n' +
    '`/groups` - List registered groups\n' +
    '`/campaigns` - Active campaigns\n' +
    '`/pause <code>` - Pause campaign\n' +
    '`/resume <code>` - Resume campaign\n' +
    '`/testsend <code>` - Test send\n' +
    '`/status` - Bot & scheduler status\n' +
    '`/registergroup` - Register this group (superadmin)',
    { parse_mode: 'Markdown' }
  );
}
