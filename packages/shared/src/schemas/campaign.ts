import { z } from 'zod';

export const campaignStatusEnum = z.enum(['DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED', 'ERROR']);
export const mediaTypeEnum = z.enum(['IMAGE', 'VIDEO', 'DOCUMENT']);
export const parseModeEnum = z.enum(['NONE', 'MARKDOWN', 'HTML']);

export const createCampaignSchema = z.object({
  name: z.string().min(1).max(255),
  code: z.string().min(1).max(50).optional(),
  messageText: z.string().min(1),
  mediaFileId: z.string().optional(),
  mediaType: mediaTypeEnum.optional(),
  buttonText: z.string().optional(),
  buttonUrl: z.string().url().optional(),
  parseMode: parseModeEnum.optional(),
  targetGroupId: z.string().cuid(),
  intervalMinutes: z.number().int().positive().min(1),
  startAt: z.string().datetime(),
  endAt: z.string().datetime().optional(),
  maxSends: z.number().int().positive().optional(),
  status: campaignStatusEnum.default('DRAFT'),
});

export const updateCampaignSchema = createCampaignSchema.partial();

export const campaignQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: campaignStatusEnum.optional(),
  search: z.string().optional(),
  sortBy: z.enum(['createdAt', 'name', 'status', 'nextSendAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>;
export type CampaignQuery = z.infer<typeof campaignQuerySchema>;