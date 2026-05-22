/**
 * Campaign validation tests — ppreklambildiri
 * Tests the /validate-message endpoint and campaign schema.
 */

import { z } from 'zod';
import { createCampaignSchema, campaignStatusEnum, parseModeEnum } from '@ppreklambildiri/shared';

describe('Campaign Zod schemas', () => {
  describe('createCampaignSchema', () => {
    const validCampaign = {
      name: 'Test Campaign',
      messageText: 'Hello world',
      targetGroupId: 'clxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
      intervalMinutes: 60,
      startAt: new Date().toISOString(),
    };

    it('accepts a valid minimal campaign', () => {
      const result = createCampaignSchema.safeParse(validCampaign);
      expect(result.success).toBe(true);
    });

    it('accepts campaign with all optional fields', () => {
      const result = createCampaignSchema.safeParse({
        ...validCampaign,
        code: 'CMP-TEST1',
        messageText: 'Test message',
        mediaFileId: 'AgACAgIAAxkDAAOZZxXqFv8X',
        mediaType: 'IMAGE',
        buttonText: 'Click here',
        buttonUrl: 'https://example.com',
        parseMode: 'MARKDOWN',
        endAt: new Date(Date.now() + 86400000).toISOString(),
        maxSends: 100,
        status: 'DRAFT',
      });
      expect(result.success).toBe(true);
    });

    it('rejects empty name', () => {
      const result = createCampaignSchema.safeParse({ ...validCampaign, name: '' });
      expect(result.success).toBe(false);
    });

    it('rejects empty messageText', () => {
      const result = createCampaignSchema.safeParse({ ...validCampaign, messageText: '' });
      expect(result.success).toBe(false);
    });

    it('rejects intervalMinutes < 1', () => {
      const result = createCampaignSchema.safeParse({ ...validCampaign, intervalMinutes: 0 });
      expect(result.success).toBe(false);
    });

    it('rejects invalid parseMode', () => {
      const result = createCampaignSchema.safeParse({ ...validCampaign, parseMode: 'BOGUS' as any });
      expect(result.success).toBe(false);
    });

    it('accepts all valid parseMode values', () => {
      for (const mode of ['NONE', 'MARKDOWN', 'HTML', undefined]) {
        const result = createCampaignSchema.safeParse({ ...validCampaign, parseMode: mode });
        expect(result.success).toBe(true);
      }
    });

    it('rejects invalid buttonUrl without https', () => {
      const result = createCampaignSchema.safeParse({ ...validCampaign, buttonText: 'Click', buttonUrl: 'http://example.com' });
      expect(result.success).toBe(false);
    });

    it('accepts valid buttonUrl with https', () => {
      const result = createCampaignSchema.safeParse({ ...validCampaign, buttonText: 'Click', buttonUrl: 'https://example.com' });
      expect(result.success).toBe(true);
    });

    it('rejects non-positive maxSends', () => {
      const result = createCampaignSchema.safeParse({ ...validCampaign, maxSends: 0 });
      expect(result.success).toBe(false);
    });

    it('rejects invalid status enum value', () => {
      const result = createCampaignSchema.safeParse({ ...validCampaign, status: 'BANANA' as any });
      expect(result.success).toBe(false);
    });

    it('accepts all valid status values', () => {
      for (const status of ['DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED', 'ERROR']) {
        const result = createCampaignSchema.safeParse({ ...validCampaign, status: status as any });
        expect(result.success).toBe(true);
      }
    });
  });

  describe('campaignStatusEnum', () => {
    it('has all expected statuses', () => {
      const expected = ['DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED', 'ERROR'];
      for (const status of expected) {
        const result = campaignStatusEnum.safeParse(status);
        expect(result.success).toBe(true);
      }
    });
  });

  describe('parseModeEnum', () => {
    it('has all expected values', () => {
      const expected = ['NONE', 'MARKDOWN', 'HTML'];
      for (const mode of expected) {
        const result = parseModeEnum.safeParse(mode);
        expect(result.success).toBe(true);
      }
    });
  });
});