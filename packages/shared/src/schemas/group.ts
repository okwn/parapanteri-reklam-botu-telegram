import { z } from 'zod';

export const groupTypeEnum = z.enum(['GROUP', 'SUPERGROUP', 'CHANNEL']);

export const createGroupSchema = z.object({
  chatId: z.string(),
  title: z.string().min(1),
  username: z.string().optional(),
  type: groupTypeEnum,
});

export const updateGroupSchema = z.object({
  title: z.string().min(1).optional(),
  username: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const groupQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(50),
  isActive: z.boolean().optional(),
  search: z.string().optional(),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type GroupQuery = z.infer<typeof groupQuerySchema>;