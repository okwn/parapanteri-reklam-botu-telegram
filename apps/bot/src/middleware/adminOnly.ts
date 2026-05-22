import { Context, MiddlewareFn } from 'telegraf';
import { checkAdmin } from '../services/auth.js';

export const adminOnly: MiddlewareFn<Context> = async (ctx, next) => {
  const isAdmin = await checkAdmin(ctx);
  if (!isAdmin) {
    await ctx.reply('⛔ Unauthorized. This bot is admin-only.');
    return;
  }
  await next();
};
