/**
 * Groups API validation tests — ppreklambildiri
 */

import { PrismaClient } from '@prisma/client';
import { createGroupSchema } from '@ppreklambildiri/shared';

describe('Groups Zod schemas', () => {
  describe('createGroupSchema', () => {
    const validGroup = {
      chatId: '-1001234567890',
      title: 'Test Group',
      type: 'SUPERGROUP' as const,
    };

    it('accepts valid group', () => {
      const result = createGroupSchema.safeParse(validGroup);
      expect(result.success).toBe(true);
    });

    it('accepts optional fields', () => {
      const result = createGroupSchema.safeParse({
        ...validGroup,
        username: 'testgroup',
        isActive: true,
        minIntervalMinutes: 30,
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid chatId format (positive number)', () => {
      const result = createGroupSchema.safeParse({ ...validGroup, chatId: '1234567890' });
      expect(result.success).toBe(false);
    });

    it('rejects empty title', () => {
      const result = createGroupSchema.safeParse({ ...validGroup, title: '' });
      expect(result.success).toBe(false);
    });

    it('rejects invalid type', () => {
      const result = createGroupSchema.safeParse({ ...validGroup, type: 'CHANNEL_BOT' as any });
      expect(result.success).toBe(false);
    });

    it('rejects negative minIntervalMinutes', () => {
      const result = createGroupSchema.safeParse({ ...validGroup, minIntervalMinutes: -1 });
      expect(result.success).toBe(false);
    });

    it('accepts all valid group types', () => {
      for (const type of ['GROUP', 'SUPERGROUP', 'CHANNEL']) {
        const result = createGroupSchema.safeParse({ ...validGroup, type });
        expect(result.success).toBe(true);
      }
    });
  });

  describe('Database group CRUD', () => {
    let prisma: PrismaClient;

    beforeAll(() => {
      prisma = new PrismaClient();
    });

    afterAll(async () => {
      await prisma.$disconnect();
    });

    it('creates a group', async () => {
      const chatId = `test-group-${Date.now()}`;
      const group = await prisma.telegramGroup.create({
        data: {
          chatId,
          title: 'Test Group',
          type: 'GROUP',
          isActive: true,
          minIntervalMinutes: 15,
        },
      });
      expect(group.chatId).toBe(chatId);
      expect(group.isActive).toBe(true);
      await prisma.telegramGroup.delete({ where: { chatId } });
    });

    it('upserts a group (idempotent)', async () => {
      const chatId = `test-upsert-${Date.now()}`;
      const first = await prisma.telegramGroup.upsert({
        where: { chatId },
        update: {},
        create: { chatId, title: 'Original', type: 'GROUP' },
      });
      const second = await prisma.telegramGroup.upsert({
        where: { chatId },
        update: { title: 'Updated' },
        create: { chatId, title: 'Original', type: 'GROUP' },
      });
      expect(first.title).toBe('Original');
      expect(second.title).toBe('Updated');
      expect(first.id).toBe(second.id);
      await prisma.telegramGroup.delete({ where: { chatId } });
    });

    it('updates isActive and lastMessageAt', async () => {
      const chatId = `test-active-${Date.now()}`;
      await prisma.telegramGroup.create({
        data: { chatId, title: 'Active Test', type: 'GROUP' },
      });
      const now = new Date();
      const updated = await prisma.telegramGroup.update({
        where: { chatId },
        data: { isActive: false, lastMessageAt: now },
      });
      expect(updated.isActive).toBe(false);
      expect(updated.lastMessageAt).toBeInstanceOf(Date);
      await prisma.telegramGroup.delete({ where: { chatId } });
    });

    it('filters active groups', async () => {
      const chatId = `test-filter-${Date.now()}`;
      await prisma.telegramGroup.create({
        data: { chatId, title: 'Filter Test', type: 'GROUP', isActive: true },
      });
      const active = await prisma.telegramGroup.findMany({ where: { isActive: true } });
      expect(active.some(g => g.chatId === chatId)).toBe(true);
      await prisma.telegramGroup.delete({ where: { chatId } });
    });
  });
});