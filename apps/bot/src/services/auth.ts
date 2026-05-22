import { Context } from 'telegraf';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function getSuperadminIds(): string[] {
  const env = process.env.ADMIN_TELEGRAM_IDS || '';
  return env.split(',').map((id) => id.trim()).filter(Boolean);
}

export async function checkAdmin(ctx: Context): Promise<boolean> {
  if (!ctx.from) return false;
  const telegramId = String(ctx.from.id);
  const superadmins = getSuperadminIds();

  if (superadmins.includes(telegramId)) return true;

  const user = await prisma.user.findUnique({
    where: { telegramId },
  });

  return !!user;
}

export async function checkSuperadmin(ctx: Context): Promise<boolean> {
  if (!ctx.from) return false;
  const telegramId = String(ctx.from.id);
  const superadmins = getSuperadminIds();
  return superadmins.includes(telegramId);
}
