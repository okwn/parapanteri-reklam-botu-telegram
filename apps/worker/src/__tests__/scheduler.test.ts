import { PrismaClient } from '@prisma/client';
import { runSchedulerTick, buildIdempotencyKey, adQueue } from '../scheduler';

const prisma = new PrismaClient();

describe('Scheduler idempotency', () => {
  const workerId = `test-worker-${Date.now()}`;

  beforeEach(async () => {
    await prisma.campaignDelivery.deleteMany({ where: { campaign: { code: { startsWith: 'TEST' } } } });
    await prisma.campaign.deleteMany({ where: { code: { startsWith: 'TEST' } } });
    await prisma.telegramGroup.deleteMany({ where: { chatId: { startsWith: 'test-' } } });
    await prisma.schedulerLock.deleteMany();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  // ─── 1. No duplicate deliveries ─────────────────────────────────────────────────
  test('runSchedulerTick does not create duplicate deliveries', async () => {
    const group = await prisma.telegramGroup.create({
      data: { chatId: `test-${Date.now()}-nd1`, title: 'Test Group ND1', type: 'GROUP' },
    });

    const now = new Date();
    const campaign = await prisma.campaign.create({
      data: {
        code: `TESTND1-${Date.now()}`,
        name: 'No Duplicate Test',
        messageText: 'Test message',
        targetGroupId: group.id,
        intervalMinutes: 60,
        startAt: new Date(now.getTime() - 1000),
        nextSendAt: new Date(now.getTime() - 1000),
        status: 'ACTIVE',
        createdByAdminId: 'test',
      },
    });

    await runSchedulerTick(`${workerId}-1`);
    await runSchedulerTick(`${workerId}-2`);

    const deliveries = await prisma.campaignDelivery.findMany({
      where: { campaignId: campaign.id },
    });

    expect(deliveries.length).toBe(1);
    expect(deliveries[0].status).toBe('QUEUED');
  });

  // ─── 2. Same idempotency key = same delivery (retry case) ──────────────────────
  test('same idempotency key on retry does not create second delivery', async () => {
    const group = await prisma.telegramGroup.create({
      data: { chatId: `test-${Date.now()}-ik1`, title: 'Test Group IK1', type: 'GROUP' },
    });

    const now = new Date();
    const campaign = await prisma.campaign.create({
      data: {
        code: `TESTIK1-${Date.now()}`,
        name: 'Idempotency Key Test',
        messageText: 'Test',
        targetGroupId: group.id,
        intervalMinutes: 60,
        startAt: new Date(now.getTime() - 1000),
        nextSendAt: new Date(now.getTime() - 1000),
        status: 'ACTIVE',
        createdByAdminId: 'test',
      },
    });

    const scheduledFor = new Date(now.getTime() - 1000);
    const key = buildIdempotencyKey(campaign.id, scheduledFor);

    // Create delivery directly (simulating a partial previous attempt)
    const existing = await prisma.campaignDelivery.create({
      data: {
        campaignId: campaign.id,
        groupId: group.id,
        status: 'QUEUED',
        scheduledFor,
        idempotencyKey: key,
      },
    });

    // Run scheduler — should skip this campaign because delivery already exists
    await runSchedulerTick(`${workerId}-3`);

    const deliveries = await prisma.campaignDelivery.findMany({
      where: { campaignId: campaign.id },
    });

    // Should still be only 1
    expect(deliveries.length).toBe(1);
    expect(deliveries[0].id).toBe(existing.id);
  });

  // ─── 3. Campaign completes after maxSends ──────────────────────────────────────
  test('campaign status becomes COMPLETED after sentCount reaches maxSends', async () => {
    const group = await prisma.telegramGroup.create({
      data: { chatId: `test-${Date.now()}-mx1`, title: 'Test Group MX1', type: 'GROUP' },
    });

    const now = new Date();
    await prisma.campaign.create({
      data: {
        code: `TESTMX1-${Date.now()}`,
        name: 'Max Sends Test',
        messageText: 'Test',
        targetGroupId: group.id,
        intervalMinutes: 60,
        startAt: new Date(now.getTime() - 1000),
        nextSendAt: new Date(now.getTime() - 1000),
        maxSends: 2,
        sentCount: 2,
        status: 'ACTIVE',
        createdByAdminId: 'test',
      },
    });

    await runSchedulerTick(`${workerId}-4`);

    const campaigns = await prisma.campaign.findMany({
      where: { code: { startsWith: `TESTMX1-${Date.now()}` } },
    });

    expect(campaigns.length).toBe(1);
    expect(campaigns[0].status).toBe('COMPLETED');
  });

  // ─── 4. Campaign pauses when group becomes inactive ───────────────────────────
  test('campaign pauses when target group is inactive', async () => {
    const group = await prisma.telegramGroup.create({
      data: { chatId: `test-${Date.now()}-pse1`, title: 'Test Group PSE1', type: 'GROUP', isActive: false },
    });

    const now = new Date();
    await prisma.campaign.create({
      data: {
        code: `TESTPSE1-${Date.now()}`,
        name: 'Pause Test',
        messageText: 'Test',
        targetGroupId: group.id,
        intervalMinutes: 60,
        startAt: new Date(now.getTime() - 1000),
        nextSendAt: new Date(now.getTime() - 1000),
        status: 'ACTIVE',
        createdByAdminId: 'test',
      },
    });

    await runSchedulerTick(`${workerId}-5`);

    const campaigns = await prisma.campaign.findMany({
      where: { code: { startsWith: `TESTPSE1-${Date.now()}` } },
    });

    expect(campaigns[0].status).toBe('PAUSED');
  });

  // ─── 5. Campaign completes when endAt has passed ───────────────────────────────
  test('campaign completes when endAt time has passed', async () => {
    const group = await prisma.telegramGroup.create({
      data: { chatId: `test-${Date.now()}-end1`, title: 'Test Group END1', type: 'GROUP' },
    });

    const now = new Date();
    await prisma.campaign.create({
      data: {
        code: `TESTEND1-${Date.now()}`,
        name: 'EndAt Test',
        messageText: 'Test',
        targetGroupId: group.id,
        intervalMinutes: 60,
        startAt: new Date(now.getTime() - 86400000),
        endAt: new Date(now.getTime() - 1000), // ended yesterday
        nextSendAt: new Date(now.getTime() - 1000),
        status: 'ACTIVE',
        createdByAdminId: 'test',
      },
    });

    await runSchedulerTick(`${workerId}-6`);

    const campaigns = await prisma.campaign.findMany({
      where: { code: { startsWith: `TESTEND1-${Date.now()}` } },
    });

    expect(campaigns[0].status).toBe('COMPLETED');
  });

  // ─── 6. Rate limit guard prevents immediate re-scheduling ────────────────────
  test('campaign skipped when group has recently received a message', async () => {
    const group = await prisma.telegramGroup.create({
      data: {
        chatId: `test-${Date.now()}-rate1`,
        title: 'Test Group Rate1',
        type: 'GROUP',
        lastMessageAt: new Date(), // just sent
        minIntervalMinutes: 5,
      },
    });

    const now = new Date();
    await prisma.campaign.create({
      data: {
        code: `TESTRATE1-${Date.now()}`,
        name: 'Rate Limit Test',
        messageText: 'Test',
        targetGroupId: group.id,
        intervalMinutes: 60,
        startAt: new Date(now.getTime() - 1000),
        nextSendAt: new Date(now.getTime() - 1000),
        status: 'ACTIVE',
        createdByAdminId: 'test',
      },
    });

    const result = await runSchedulerTick(`${workerId}-7`);

    expect(result.skipped).toBe(1);
    expect(result.enqueued).toBe(0);

    const campaigns = await prisma.campaign.findMany({
      where: { code: { startsWith: `TESTRATE1-${Date.now()}` } },
    });

    // Campaign should NOT have been marked as sent
    expect(campaigns[0].sentCount).toBe(0);
  });

  // ─── 7. buildIdempotencyKey is deterministic ───────────────────────────────────
  test('buildIdempotencyKey produces same key for same campaign and time', () => {
    const campaignId = 'camp123';
    const scheduledFor = new Date('2025-01-01T12:00:00Z');

    const key1 = buildIdempotencyKey(campaignId, scheduledFor);
    const key2 = buildIdempotencyKey(campaignId, scheduledFor);

    expect(key1).toBe(key2);
    expect(key1).toBe('camp123:1735831200000');
  });

  test('buildIdempotencyKey produces different keys for different times', () => {
    const campaignId = 'camp123';
    const t1 = new Date('2025-01-01T12:00:00Z');
    const t2 = new Date('2025-01-01T12:00:01Z');

    const key1 = buildIdempotencyKey(campaignId, t1);
    const key2 = buildIdempotencyKey(campaignId, t2);

    expect(key1).not.toBe(key2);
  });
});

describe('Publish job failure modes', () => {
  // These tests verify the Telegram error classification logic
  // by checking that specific error types are handled correctly.

  test('idempotencyKey unique constraint prevents duplicate delivery rows', async () => {
    const group = await prisma.telegramGroup.create({
      data: { chatId: `test-${Date.now()}-dup1`, title: 'Test Dup', type: 'GROUP' },
    });

    const now = new Date();
    const campaign = await prisma.campaign.create({
      data: {
        code: `TESTDUP1-${Date.now()}`,
        name: 'Dup Test',
        messageText: 'Test',
        targetGroupId: group.id,
        intervalMinutes: 60,
        startAt: new Date(now.getTime() - 1000),
        nextSendAt: new Date(now.getTime() - 1000),
        status: 'ACTIVE',
        createdByAdminId: 'test',
      },
    });

    const scheduledFor = new Date(now.getTime() - 1000);
    const key = buildIdempotencyKey(campaign.id, scheduledFor);

    // First delivery
    await prisma.campaignDelivery.create({
      data: {
        campaignId: campaign.id,
        groupId: group.id,
        status: 'QUEUED',
        scheduledFor,
        idempotencyKey: key,
      },
    });

    // Try to create second delivery with same idempotencyKey — should throw
    let errorThrown = false;
    try {
      await prisma.campaignDelivery.create({
        data: {
          campaignId: campaign.id,
          groupId: group.id,
          status: 'QUEUED',
          scheduledFor,
          idempotencyKey: key, // same key
        },
      });
    } catch (err: any) {
      errorThrown = true;
      expect(err.message).toContain('Unique constraint');
    }

    expect(errorThrown).toBe(true);
  });
});