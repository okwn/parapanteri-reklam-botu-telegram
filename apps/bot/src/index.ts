import { Telegraf } from 'telegraf';
import { PrismaClient } from '@prisma/client';
import { adminOnly } from './middleware/adminOnly.js';
import { startCommand } from './commands/start.js';
import { helpCommand } from './commands/help.js';
import { whoamiCommand } from './commands/whoami.js';
import { groupsCommand } from './commands/groups.js';
import { campaignsCommand } from './commands/campaigns.js';
import { pauseCommand } from './commands/pause.js';
import { resumeCommand } from './commands/resume.js';
import { testsendCommand } from './commands/testsend.js';
import { statusCommand } from './commands/status.js';
import { registergroupCommand } from './commands/registergroup.js';

const bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN || '');
const prisma = new PrismaClient();

bot.use(async (ctx, next) => {
  (ctx as any).prisma = prisma;
  await next();
});

// Public commands
bot.command('start', startCommand);
bot.command('help', helpCommand);

// Admin commands
bot.command('whoami', adminOnly, whoamiCommand);
bot.command('groups', adminOnly, groupsCommand);
bot.command('campaigns', adminOnly, campaignsCommand);
bot.command('pause', adminOnly, pauseCommand);
bot.command('resume', adminOnly, resumeCommand);
bot.command('testsend', adminOnly, testsendCommand);
bot.command('status', adminOnly, statusCommand);

// Superadmin only
bot.command('registergroup', registergroupCommand);

bot.catch((err, ctx) => {
  console.error('Bot error:', err);
  ctx.reply('An error occurred.').catch(() => {});
});

bot.launch({ dropPendingUpdates: true }).then(() => {
  console.log('PReklamBildiri bot running');
});

process.on('SIGTERM', async () => {
  bot.stop('SIGTERM');
  await prisma.$disconnect();
});