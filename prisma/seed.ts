/**
 * Dev seed script — ppreklambildiri
 * Run with: pnpm --filter api db:seed
 * Requires DATABASE_URL, REDIS_URL, and TELEGRAM_BOT_TOKEN to be set.
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding ppreklambildiri...');

  // ── User (admin owner) ───────────────────────────────────────────────────────
  const user = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      passwordHash: '!', // unused — auth via JWT
      name: 'System Admin',
      role: 'SUPERADMIN',
    },
  });
  console.log(`User: ${user.email} (role: ${user.role})`);

  // ── Sample Telegram Groups ───────────────────────────────────────────────────
  const groups = await Promise.all([
    prisma.telegramGroup.upsert({
      where: { chatId: '-1001234567890' },
      update: {},
      create: {
        chatId: '-1001234567890',
        title: 'Tech Talks Türkiye',
        username: 'techtalks_tr',
        type: 'SUPERGROUP',
        isActive: true,
        minIntervalMinutes: 30,
        lastSeenAt: new Date(),
      },
    }),
    prisma.telegramGroup.upsert({
      where: { chatId: '-1009876543210' },
      update: {},
      create: {
        chatId: '-1009876543210',
        title: 'Startup İstanbul',
        username: 'startup_ist',
        type: 'SUPERGROUP',
        isActive: true,
        minIntervalMinutes: 60,
        lastSeenAt: new Date(),
      },
    }),
    prisma.telegramGroup.upsert({
      where: { chatId: '-1001111222233' },
      update: {},
      create: {
        chatId: '-1001111222233',
        title: 'Kripto Türkiye',
        username: null,
        type: 'GROUP',
        isActive: false, // inactive — for testing
        minIntervalMinutes: 15,
        lastSeenAt: new Date(Date.now() - 86400000 * 7),
      },
    }),
  ]);
  console.log(`Created/updated ${groups.length} groups (2 active, 1 inactive)`);

  // ── Sample Campaigns ────────────────────────────────────────────────────────
  const [techGroup, startupGroup, inactiveGroup] = groups;
  const now = new Date();

  const campaigns = await Promise.all([
    // ACTIVE campaign
    prisma.campaign.upsert({
      where: { code: 'CMP-SEED01' },
      update: {},
      create: {
        code: 'CMP-SEED01',
        name: 'TechCorp Spring Campaign',
        messageText: '🚀 *TechCorp Spring Sale*\n\nGet 40% off all enterprise plans this month. Limited time offer!',
        parseMode: 'MARKDOWN',
        mediaFileId: null,
        mediaType: null,
        buttonText: 'Learn More',
        buttonUrl: 'https://techcorp.example.com/spring',
        targetGroupId: techGroup.id,
        intervalMinutes: 120,
        startAt: new Date(now.getTime() - 86400000),
        endAt: new Date(now.getTime() + 86400000 * 30),
        maxSends: 100,
        sentCount: 14,
        lastSentAt: new Date(now.getTime() - 3600000),
        nextSendAt: new Date(now.getTime() + 3600000 * 2),
        status: 'ACTIVE',
        createdByAdminId: user.id,
      },
    }),

    // PAUSED campaign
    prisma.campaign.upsert({
      where: { code: 'CMP-SEED02' },
      update: {},
      create: {
        code: 'CMP-SEED02',
        name: 'StartupXYZ Promotional',
        messageText: '🎉 StartupXYZ is hiring! Join our growing team and shape the future of fintech.',
        parseMode: 'NONE',
        targetGroupId: startupGroup.id,
        intervalMinutes: 240,
        startAt: new Date(now.getTime() - 86400000 * 3),
        endAt: new Date(now.getTime() + 86400000 * 14),
        maxSends: 50,
        sentCount: 8,
        lastSentAt: new Date(now.getTime() - 86400000),
        nextSendAt: null,
        status: 'PAUSED',
        createdByAdminId: user.id,
      },
    }),

    // DRAFT campaign
    prisma.campaign.upsert({
      where: { code: 'CMP-SEED03' },
      update: {},
      create: {
        code: 'CMP-SEED03',
        name: 'Fashion Forward Summer',
        messageText: '☀️ Summer collection is here! Use code SUMMER25 for exclusive discounts.',
        parseMode: 'HTML',
        targetGroupId: startupGroup.id,
        intervalMinutes: 180,
        startAt: new Date(now.getTime() + 86400000 * 7),
        endAt: new Date(now.getTime() + 86400000 * 45),
        status: 'DRAFT',
        createdByAdminId: user.id,
      },
    }),

    // COMPLETED campaign
    prisma.campaign.upsert({
      where: { code: 'CMP-SEED04' },
      update: {},
      create: {
        code: 'CMP-SEED04',
        name: 'Winter Promo 2025',
        messageText: '❄️ Winter special: 30% off all products until end of February!',
        parseMode: 'MARKDOWN',
        targetGroupId: techGroup.id,
        intervalMinutes: 60,
        startAt: new Date(now.getTime() - 86400000 * 60),
        endAt: new Date(now.getTime() - 86400000 * 5),
        maxSends: 200,
        sentCount: 200,
        lastSentAt: new Date(now.getTime() - 86400000 * 5),
        nextSendAt: null,
        status: 'COMPLETED',
        createdByAdminId: user.id,
      },
    }),
  ]);
  console.log(`Created/updated ${campaigns.length} campaigns`);

  // ── Sample Campaign Deliveries ───────────────────────────────────────────────
  const [activeCampaign] = campaigns;

  const deliveryStatuses = ['SENT', 'SENT', 'SENT', 'QUEUED', 'FAILED'] as const;

  const deliveries = await Promise.all([
    prisma.campaignDelivery.upsert({
      where: { idempotencyKey: `${activeCampaign.id}:${now.getTime() - 86400000 * 2}` },
      update: {},
      create: {
        campaignId: activeCampaign.id,
        groupId: techGroup.id,
        telegramMessageId: '111111111',
        status: 'SENT',
        scheduledFor: new Date(now.getTime() - 86400000 * 2),
        sentAt: new Date(now.getTime() - 86400000 * 2),
        idempotencyKey: `${activeCampaign.id}:${now.getTime() - 86400000 * 2}`,
      },
    }),
    prisma.campaignDelivery.upsert({
      where: { idempotencyKey: `${activeCampaign.id}:${now.getTime() - 86400000}` },
      update: {},
      create: {
        campaignId: activeCampaign.id,
        groupId: techGroup.id,
        telegramMessageId: '222222222',
        status: 'SENT',
        scheduledFor: new Date(now.getTime() - 86400000),
        sentAt: new Date(now.getTime() - 86400000),
        idempotencyKey: `${activeCampaign.id}:${now.getTime() - 86400000}`,
      },
    }),
    prisma.campaignDelivery.upsert({
      where: { idempotencyKey: `${activeCampaign.id}:${now.getTime()}` },
      update: {},
      create: {
        campaignId: activeCampaign.id,
        groupId: techGroup.id,
        telegramMessageId: '333333333',
        status: 'SENT',
        scheduledFor: new Date(now),
        sentAt: new Date(now),
        idempotencyKey: `${activeCampaign.id}:${now.getTime()}`,
      },
    }),
    prisma.campaignDelivery.upsert({
      where: { idempotencyKey: `${activeCampaign.id}:${now.getTime() + 86400000}` },
      update: {},
      create: {
        campaignId: activeCampaign.id,
        groupId: techGroup.id,
        status: 'QUEUED',
        scheduledFor: new Date(now.getTime() + 86400000),
        idempotencyKey: `${activeCampaign.id}:${now.getTime() + 86400000}`,
      },
    }),
    prisma.campaignDelivery.upsert({
      where: { idempotencyKey: `${activeCampaign.id}:${now.getTime() - 86400000 * 5}` },
      update: {},
      create: {
        campaignId: activeCampaign.id,
        groupId: techGroup.id,
        status: 'FAILED',
        errorMessage: 'Bot was blocked by user',
        scheduledFor: new Date(now.getTime() - 86400000 * 5),
        idempotencyKey: `${activeCampaign.id}:${now.getTime() - 86400000 * 5}`,
      },
    }),
  ]);
  console.log(`Created/updated ${deliveries.length} deliveries`);

  // ── SchedulerLock ───────────────────────────────────────────────────────────
  await prisma.schedulerLock.deleteMany({ where: { lockKey: 'scheduler:main' } }).catch(() => {});

  console.log('\nSeed complete.');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());