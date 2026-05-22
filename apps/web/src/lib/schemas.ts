import { z } from 'zod';

export const loginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

export const campaignSchema = z.object({
  name: z.string().min(1, 'Campaign name is required').max(100),
  message: z.string().min(1, 'Message is required').max(4096),
  targetGroupId: z.string().optional(),
  scheduledAt: z.string().optional(),
  interval: z.enum(['once', 'hourly', 'daily', 'weekly']).default('once'),
  isActive: z.boolean().default(true),
  mediaFileId: z.string().optional(),
  mediaType: z.enum(['IMAGE', 'VIDEO', 'DOCUMENT']).optional(),
  buttonText: z.string().max(64).optional(),
  buttonUrl: z.string().url().optional(),
  parseMode: z.enum(['NONE', 'MARKDOWN', 'HTML']).default('NONE'),
});

export const groupSchema = z.object({
  name: z.string().min(1, 'Group name is required'),
  telegramGroupId: z.string().min(1, 'Telegram group ID is required'),
  isActive: z.boolean().default(true),
});

export const settingsSchema = z.object({
  globalRateLimit: z.number().min(1).max(1000).default(30),
  defaultInterval: z.enum(['hourly', 'daily', 'weekly']).default('daily'),
  defaultTimezone: z.string().default('Europe/Istanbul'),
  failureRetryAttempts: z.number().min(0).max(10).default(3),
  failureRetryDelay: z.number().min(1).max(3600).default(300),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CampaignInput = z.infer<typeof campaignSchema>;
export type GroupInput = z.infer<typeof groupSchema>;
export type SettingsInput = z.infer<typeof settingsSchema>;