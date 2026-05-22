import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createCampaignSchema, updateCampaignSchema, campaignQuerySchema } from '@ppreklambildiri/shared';

interface Params { id: string; }
interface Query { page?: string; limit?: string; status?: string; search?: string; sortBy?: string; sortOrder?: string; }

function generateCampaignCode(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = 'CMP-';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

export async function campaignsRouter(fastify: FastifyInstance) {

  interface ValidateMessageBody { messageText?: string; mediaFileId?: string; mediaType?: string; buttonText?: string; buttonUrl?: string; parseMode?: string; }

  // Validate message endpoint
  fastify.post('/validate-message', async (request: FastifyRequest<{ Body: ValidateMessageBody }>, reply: FastifyReply) => {
    const body = request.body || {} as ValidateMessageBody;
    const { messageText, mediaFileId, mediaType, buttonText, buttonUrl, parseMode } = body;
    const errors: Record<string, string> = {};
    const warnings: string[] = [];

    if (!messageText && !mediaFileId) {
      errors.messageText = 'Required when no media is attached';
    }
    if (messageText && messageText.length > 4096) {
      errors.messageText = 'Message text exceeds 4096 character limit';
    }
    if (mediaType && !mediaFileId) {
      errors.mediaFileId = 'Media type specified without file_id';
    }
    if (mediaFileId && !mediaType) {
      errors.mediaType = 'File_id specified without media type';
    }
    if (buttonText && buttonUrl && !buttonUrl.startsWith('https://')) {
      errors.buttonUrl = 'Must be a valid HTTPS URL';
    }
    if (buttonText && buttonText.length > 64) {
      errors.buttonText = 'Button text exceeds 64 character limit';
    }
    const validParseModes = ['NONE', 'MARKDOWN', 'HTML', null, undefined];
    if (parseMode && !validParseModes.includes(parseMode)) {
      errors.parseMode = 'Invalid — must be NONE, MARKDOWN, or HTML';
    }
    if (!messageText && mediaFileId) {
      warnings.push('Sending media only — no text caption');
    }

    if (Object.keys(errors).length > 0) {
      return reply.send({ valid: false, errors });
    }
    return reply.send({ valid: true, warnings: warnings.length > 0 ? warnings : undefined });
  });

  fastify.get('/', async (request: FastifyRequest<{ Querystring: Query }>, reply: FastifyReply) => {
    const query = campaignQuerySchema.parse(request.query);
    const { page, limit, status, search, sortBy, sortOrder } = query;
    const skip = (page - 1) * limit;

    const where: any = {};
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [campaigns, total] = await Promise.all([
      fastify.prisma.campaign.findMany({
        where,
        include: { targetGroup: true },
        orderBy: { [sortBy]: sortOrder },
        skip,
        take: limit,
      }),
      fastify.prisma.campaign.count({ where }),
    ]);

    return reply.send({
      data: campaigns,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  });

  fastify.get<{ Params: Params }>('/:id', async (request, reply) => {
    const campaign = await fastify.prisma.campaign.findUnique({
      where: { id: request.params.id },
      include: {
        targetGroup: true,
        deliveries: { orderBy: { scheduledFor: 'desc' }, take: 100 },
      },
    });
    if (!campaign) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Campaign not found' } });
    }
    return reply.send({ data: campaign });
  });

  fastify.post('/', async (request: FastifyRequest, reply: FastifyReply) => {
    const data = createCampaignSchema.parse(request.body);

    let code = data.code;
    if (!code) {
      code = generateCampaignCode();
      const existing = await fastify.prisma.campaign.findUnique({ where: { code } });
      if (existing) code = generateCampaignCode() + Math.floor(Math.random() * 100);
    }

    const byCode = await fastify.prisma.campaign.findUnique({ where: { code } });
    if (byCode) {
      return reply.status(400).send({ error: { code: 'DUPLICATE_CODE', message: 'Campaign code already exists' } });
    }

    const createdByAdminId = 'placeholder';
    const parseModeVal = (data as any).parseMode ?? null;

    const campaign = await fastify.prisma.campaign.create({
      data: {
        code,
        name: data.name,
        messageText: data.messageText,
        mediaFileId: data.mediaFileId,
        mediaType: data.mediaType,
        buttonText: data.buttonText,
        buttonUrl: data.buttonUrl,
        parseMode: parseModeVal,
        targetGroupId: data.targetGroupId,
        intervalMinutes: data.intervalMinutes,
        startAt: new Date(data.startAt),
        endAt: data.endAt ? new Date(data.endAt) : null,
        maxSends: data.maxSends,
        status: data.status,
        createdByAdminId,
      },
    });

    return reply.status(201).send({ data: campaign });
  });

  fastify.patch<{ Params: Params }>('/:id', async (request: FastifyRequest<{ Params: Params }>, reply: FastifyReply) => {
    const data = updateCampaignSchema.parse(request.body as Record<string, unknown>);
    const updateData: any = { ...data };

    if (data.startAt) updateData.startAt = new Date(data.startAt);
    if (data.endAt) updateData.endAt = new Date(data.endAt);

    const campaign = await fastify.prisma.campaign.update({
      where: { id: request.params.id },
      data: updateData,
    });
    return reply.send({ data: campaign });
  });

  const setStatus = async (id: string, status: string) => {
    return fastify.prisma.campaign.update({ where: { id }, data: { status } as any });
  };

  fastify.post<{ Params: Params }>('/:id/activate', async (request, reply) => {
    const { id } = request.params;
    const token = process.env.TELEGRAM_BOT_TOKEN;

    const campaign = await fastify.prisma.campaign.findUnique({
      where: { id },
      include: { targetGroup: true },
    });

    if (!campaign) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Campaign not found' } });
    }

    const validStatuses = ['DRAFT', 'PAUSED'];
    if (!validStatuses.includes(campaign.status)) {
      return reply.status(400).send({
        error: { code: 'INVALID_STATUS', message: `Cannot activate campaign in ${campaign.status} state` }
      });
    }

    if (!campaign.targetGroup) {
      return reply.status(400).send({ error: { code: 'NO_TARGET_GROUP', message: 'Target group not found' } });
    }

    if (!campaign.targetGroup.isActive) {
      return reply.status(400).send({ error: { code: 'GROUP_INACTIVE', message: 'Target group is inactive' } });
    }

    if (!campaign.messageText && !campaign.mediaFileId) {
      return reply.status(400).send({ error: { code: 'NO_CONTENT', message: 'Campaign has no message text and no media' } });
    }

    if (campaign.mediaType && !campaign.mediaFileId) {
      return reply.status(400).send({ error: { code: 'INVALID_MEDIA', message: 'Media type specified without file_id' } });
    }
    if (campaign.mediaFileId && !campaign.mediaType) {
      return reply.status(400).send({ error: { code: 'INVALID_MEDIA', message: 'File_id specified without media type' } });
    }

    if (campaign.intervalMinutes < 1) {
      return reply.status(400).send({ error: { code: 'INVALID_INTERVAL', message: 'Interval must be at least 1 minute' } });
    }

    if (campaign.endAt && campaign.endAt <= campaign.startAt) {
      return reply.status(400).send({ error: { code: 'INVALID_DATE', message: 'End date must be after start date' } });
    }

    // Permission check via getChat
    if (token) {
      try {
        const chatResponse = await fetch(
          `https://api.telegram.org/bot${token}/getChat?chat_id=${campaign.targetGroup.chatId}`
        );
        const chatResult = await chatResponse.json() as { ok?: boolean; description?: string };
        if (!chatResult.ok) {
          return reply.status(400).send({
            error: { code: 'NO_PERMISSION', message: 'Bot does not have permission to send to target group' }
          });
        }
      } catch {
        return reply.status(400).send({
          error: { code: 'PERMISSION_CHECK_FAILED', message: 'Could not verify bot permissions' }
        });
      }

      // Dry-run test send using inline Telegram API call (worker module not available at compile time)
      try {
        const msgPayload: Record<string, unknown> = {
          chat_id: campaign.targetGroup.chatId,
          text: campaign.messageText || 'Test',
        };
        if (campaign.parseMode && campaign.parseMode !== 'NONE') {
          msgPayload.parse_mode = campaign.parseMode;
        }
        const dryRunRes = await fetch(
          `https://api.telegram.org/bot${token}/sendMessage`,
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(msgPayload) }
        );
        const dryRunJson = await dryRunRes.json() as { ok?: boolean; description?: string };
        if (!dryRunJson.ok) {
          return reply.status(400).send({ error: { code: 'DRY_RUN_FAILED', message: `Dry-run send failed: ${dryRunJson.description}` } });
        }
      } catch (err) {
        return reply.status(400).send({
          error: { code: 'DRY_RUN_FAILED', message: `Dry-run send failed: ${err}` }
        });
      }
    }

    const nextSendAt = campaign.startAt > new Date() ? campaign.startAt : new Date();

    const updated = await fastify.prisma.campaign.update({
      where: { id },
      data: { status: 'ACTIVE', nextSendAt },
    });

    return reply.send({ data: updated });
  });

  fastify.post<{ Params: Params }>('/:id/pause', async (request, reply) => {
    const campaign = await setStatus(request.params.id, 'PAUSED');
    return reply.send({ data: campaign });
  });

  fastify.post<{ Params: Params }>('/:id/resume', async (request, reply) => {
    const campaign = await setStatus(request.params.id, 'ACTIVE');
    return reply.send({ data: campaign });
  });

  fastify.post<{ Params: Params }>('/:id/cancel', async (request, reply) => {
    const campaign = await setStatus(request.params.id, 'CANCELLED');
    return reply.send({ data: campaign });
  });

  fastify.post<{ Params: Params; Body: { chatId?: string } }>('/:id/test-send', async (request, reply) => {
    const { id } = request.params;
    const { chatId: targetChatId } = request.body || {};
    const testChatId = targetChatId || process.env.TEST_CHAT_ID;

    if (!testChatId) {
      return reply.status(400).send({
        error: { code: 'NOT_CONFIGURED', message: 'TEST_CHAT_ID not configured. Set TEST_CHAT_ID env var or pass { chatId } in body.' }
      });
    }

    const campaign = await fastify.prisma.campaign.findUnique({
      where: { id },
      include: { targetGroup: true },
    });

    if (!campaign) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Campaign not found' } });
    }

    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) {
      return reply.status(500).send({ error: { code: 'NO_BOT_TOKEN', message: 'Telegram bot token not configured' } });
    }

    // Permission check
    try {
      const chatResponse = await fetch(
        `https://api.telegram.org/bot${token}/getChat?chat_id=${testChatId}`
      );
      const chatResult = await chatResponse.json() as { ok?: boolean; description?: string };
      if (!chatResult.ok) {
        return reply.status(400).send({
          error: { code: 'NO_PERMISSION', message: `Cannot access chat ${testChatId}: ${chatResult.description}` }
        });
      }
    } catch (err) {
      return reply.status(400).send({ error: { code: 'PERMISSION_CHECK_FAILED', message: String(err) } });
    }

    // Send via Telegram API directly
    try {
      const msgPayload: Record<string, unknown> = {
        chat_id: testChatId,
      };
      if (campaign.mediaFileId && campaign.mediaType) {
        const mediaKey = campaign.mediaType === 'IMAGE' ? 'photo' : campaign.mediaType === 'VIDEO' ? 'video' : 'document';
        (msgPayload as any)[mediaKey] = campaign.mediaFileId;
        msgPayload.caption = campaign.messageText || 'Test message';
      } else {
        msgPayload.text = campaign.messageText || 'Test message';
      }
      if (campaign.buttonText && campaign.buttonUrl) {
        msgPayload.reply_markup = JSON.stringify({
          inline_keyboard: [[{ text: campaign.buttonText, url: campaign.buttonUrl }]],
        });
      }
      const sendRes = await fetch(
        `https://api.telegram.org/bot${token}/sendMessage`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(msgPayload) }
      );
      const sendJson = await sendRes.json() as { ok?: boolean; result?: { message_id?: number }; description?: string };
      if (!sendJson.ok) {
        return reply.status(500).send({ error: { code: 'SEND_FAILED', message: sendJson.description || 'Send failed' } });
      }
      return reply.send({ success: true, telegramMessageId: sendJson.result?.message_id, targetChatId: testChatId });
    } catch (err) {
      return reply.status(500).send({ error: { code: 'SEND_FAILED', message: String(err) } });
    }
  });

  fastify.get<{ Params: Params }>('/:id/deliveries', async (request, reply) => {
    const deliveries = await fastify.prisma.campaignDelivery.findMany({
      where: { campaignId: request.params.id },
      include: { group: true },
      orderBy: { scheduledFor: 'desc' },
      take: 100,
    });
    return reply.send({ data: deliveries });
  });
}