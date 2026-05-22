import { Job } from 'bullmq';
import { PrismaClient, CampaignDelivery } from '@prisma/client';
import { sendTelegramMessage, TelegramError } from '../services/telegram.js';
import { buildIdempotencyKey } from '../scheduler.js';

const prisma = new PrismaClient();

// ─── Types ───────────────────────────────────────────────────────────────────

export interface PublishJobData {
  deliveryId: string;
  campaignId: string;
  groupId: string;
  idempotencyKey: string;
  attempt: number;
}

// ─── Failure Classification ──────────────────────────────────────────────────

enum FailureType {
  TRANSIENT   = 'TRANSIENT',   // Retry: network timeout, rate limit, server error
  CLIENT      = 'CLIENT',      // No retry: validation error, bad request
  PERMANENT   = 'PERMANENT',   // Never retry: invalid token, bot blocked, no permission
}

/**
 * Classify a Telegram API error to determine retry strategy.
 */
function classifyTelegramError(err: TelegramError): FailureType {
  const code = err.statusCode;

  // Permanent failures — do not retry
  if (code === 401) return FailureType.PERMANENT; // Unauthorized: invalid bot token
  if (code === 403) {
    if (err.description?.includes('bot was blocked by the user')) return FailureType.PERMANENT;
    if (err.description?.includes('user is deactivated')) return FailureType.PERMANENT;
    if (err.description?.includes('have no rights to send a message')) return FailureType.PERMANENT;
    return FailureType.CLIENT;
  }
  if (code === 400) {
    if (err.description?.includes('file_id')) return FailureType.PERMANENT; // invalid file_id
    if (err.description?.includes('chat not found')) return FailureType.PERMANENT;
    if (err.description?.includes('wrong file_id')) return FailureType.PERMANENT;
    return FailureType.CLIENT;
  }

  // Transient failures — safe to retry
  if (code === 429) return FailureType.TRANSIENT; // Rate limited (retry_after)
  if (code === 500) return FailureType.TRANSIENT; // Telegram internal server error
  if (code === 502) return FailureType.TRANSIENT; // Bad gateway

  // Network errors
  if (err.isNetworkError) return FailureType.TRANSIENT;

  return FailureType.TRANSIENT;
}

// ─── Structured Logging ──────────────────────────────────────────────────────

function log(level: 'info' | 'warn' | 'error', msg: string, meta?: Record<string, unknown>) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    component: 'publish-worker',
    message: msg,
    ...meta,
  }));
}

// ─── Core Job Processor ──────────────────────────────────────────────────────

export async function processPublishJob(job: Job<PublishJobData>): Promise<void> {
  const { deliveryId, campaignId, groupId, idempotencyKey, attempt } = job.data;
  const correlationId = idempotencyKey;

  log('info', 'Processing publish job', { correlationId, deliveryId, campaignId, attempt });

  // ── 1. Idempotency guard: verify delivery is still QUEUED ─────────────────
  // If another attempt already succeeded or is in-flight, bail out.
  const delivery = await prisma.campaignDelivery.findUnique({
    where: { id: deliveryId },
    include: { campaign: true, group: true },
  });

  if (!delivery) {
    log('warn', 'Delivery not found, skipping', { correlationId, deliveryId });
    return; // Don't throw — job will not be retried
  }

  if (delivery.status !== 'QUEUED') {
    log('info', 'Delivery already processed, skipping', {
      correlationId,
      deliveryId,
      status: delivery.status,
    });
    return; // Idempotent: already handled
  }

  // Double-check idempotency key matches
  if (delivery.idempotencyKey !== idempotencyKey) {
    log('warn', 'Idempotency key mismatch, skipping', {
      correlationId,
      expected: delivery.idempotencyKey,
      received: idempotencyKey,
    });
    return;
  }

  const { campaign, group } = delivery;

  // Map Prisma ParseMode enum to Telegram parse mode string
  // Prisma enum: NONE | MARKDOWN | HTML
  // Telegram string: 'None' | 'Markdown' | 'HTML'
  const parseModeMap: Record<string, 'None' | 'Markdown' | 'HTML'> = {
    NONE: 'None',
    MARKDOWN: 'Markdown',
    HTML: 'HTML',
  };
  const parseMode: 'None' | 'Markdown' | 'HTML' | undefined =
    campaign.parseMode ? (parseModeMap[campaign.parseMode] ?? 'None') : 'None';

  // ── 2. Send to Telegram ───────────────────────────────────────────────────
  let telegramResult: { message_id: number } | null = null;
  let telegramError: TelegramError | null = null;

  try {
    telegramResult = await sendTelegramMessage({
      chatId: groupId,
      text: campaign.messageText,
      mediaFileId: campaign.mediaFileId ?? undefined,
      mediaType: campaign.mediaType ?? undefined,
      buttonText: campaign.buttonText ?? undefined,
      buttonUrl: campaign.buttonUrl ?? undefined,
      parseMode,
    });
  } catch (err) {
    telegramError = err instanceof TelegramError ? err : new TelegramError(String(err), 0);
  }

  // ── 3. Handle Telegram errors ──────────────────────────────────────────────
  if (telegramError) {
    const failureType = classifyTelegramError(telegramError);

    if (failureType === FailureType.PERMANENT) {
      // Mark delivery as permanently failed (no retry)
      await markDeliveryFailed(prisma, deliveryId, telegramError.message, campaignId, groupId);
      await handlePermanentFailure(prisma, campaignId, groupId, telegramError);
      log('error', 'Permanent Telegram error, delivery failed', {
        correlationId,
        statusCode: telegramError.statusCode,
        description: telegramError.description,
        failureType,
      });
      return; // Don't throw — no point retrying
    }

    if (failureType === FailureType.CLIENT) {
      // Mark delivery as failed (no retry — bad request)
      await markDeliveryFailed(prisma, deliveryId, telegramError.message, campaignId, groupId);
      log('error', 'Client Telegram error, delivery failed (no retry)', {
        correlationId,
        statusCode: telegramError.statusCode,
        description: telegramError.description,
        failureType,
      });
      return; // Don't throw
    }

    // TRANSIENT — retry after delay
    if (failureType === FailureType.TRANSIENT) {
      const retryDelay = telegramError.retryAfterMs ?? Math.min(attempt * 5000, 60000);
      log('warn', 'Transient Telegram error, will retry', {
        correlationId,
        statusCode: telegramError.statusCode,
        description: telegramError.description,
        retryDelay,
        attempt,
      });
      // Re-throw to trigger BullMQ retry with backoff
      const retryErr = new Error(`TRANSIENT:${telegramError.statusCode}:${telegramError.message}`);
      (retryErr as any).retryDelay = retryDelay;
      throw retryErr;
    }
  }

  // ── 4. Success — transactional update ─────────────────────────────────────
  // All state changes happen in a single transaction to maintain consistency.
  await prisma.$transaction(async (tx) => {
    // Update delivery
    await tx.campaignDelivery.update({
      where: { id: deliveryId },
      data: {
        status: 'SENT',
        telegramMessageId: String(telegramResult!.message_id),
        sentAt: new Date(),
        errorMessage: null,
      },
    });

    // Update group: record last message time (for rate limiting)
    await tx.telegramGroup.update({
      where: { id: groupId },
      data: { lastMessageAt: new Date() },
    });

    // Update campaign: check if maxSends or endAt reached
    const updatedCampaign = await tx.campaign.findUnique({ where: { id: campaignId } });
    if (!updatedCampaign) return;

    let newStatus: 'ACTIVE' | 'COMPLETED' | 'PAUSED' | 'ERROR' | undefined;
    let statusNote = '';

    if (updatedCampaign.maxSends && updatedCampaign.sentCount >= updatedCampaign.maxSends) {
      newStatus = 'COMPLETED';
      statusNote = 'maxSends reached';
    } else if (updatedCampaign.endAt && new Date() > updatedCampaign.endAt) {
      newStatus = 'COMPLETED';
      statusNote = 'endAt passed';
    }

    if (newStatus) {
      await tx.campaign.update({
        where: { id: campaignId },
        data: { status: newStatus },
      });
    }
  });

  log('info', 'Delivery sent successfully', {
    correlationId,
    deliveryId,
    telegramMessageId: telegramResult!.message_id,
    campaignId,
    sentCount: campaign.sentCount,
  });
}

// ─── Failure Recording ────────────────────────────────────────────────────────

async function markDeliveryFailed(
  prisma: PrismaClient,
  deliveryId: string,
  errorMessage: string,
  campaignId: string,
  groupId: string
): Promise<void> {
  await prisma.campaignDelivery.update({
    where: { id: deliveryId },
    data: {
      status: 'FAILED',
      errorMessage: errorMessage.slice(0, 500),
      sentAt: new Date(),
    },
  });
}

async function handlePermanentFailure(
  prisma: PrismaClient,
  campaignId: string,
  groupId: string,
  err: TelegramError
): Promise<void> {
  const code = err.statusCode;

  // Bot blocked by user — mark group inactive
  if (code === 403 && err.description?.includes('bot was blocked by the user')) {
    await prisma.telegramGroup.update({
      where: { id: groupId },
      data: { isActive: false },
    });
    log('warn', 'Group marked inactive: bot blocked by user', { groupId, campaignId });
    return;
  }

  // Bot token invalid — log critical error (no auto-recovery possible)
  if (code === 401) {
    log('error', 'Bot token invalid — manual intervention required', { campaignId });
    // Mark campaign as ERROR so it stops being scheduled
    await prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'ERROR' },
    });
    return;
  }

  // No permission to send messages
  if (code === 403 && err.description?.includes('have no rights')) {
    await prisma.telegramGroup.update({
      where: { id: groupId },
      data: { isActive: false },
    });
    log('warn', 'Group marked inactive: bot has no send rights', { groupId, campaignId });
    return;
  }

  // Invalid file_id (media) — mark campaign as ERROR after repeated failures
  if (code === 400 && err.description?.includes('file_id')) {
    // Count how many recent failures this campaign has
    const recentFailures = await prisma.campaignDelivery.count({
      where: {
        campaignId,
        status: 'FAILED',
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    });

    if (recentFailures >= 3) {
      await prisma.campaign.update({
        where: { id: campaignId },
        data: { status: 'ERROR' },
      });
      log('error', 'Campaign marked ERROR: repeated invalid file_id failures', {
        campaignId,
        recentFailures,
      });
    }
    return;
  }
}

// ─── Retry-After Scheduler ───────────────────────────────────────────────────
// When Telegram returns 429, we reschedule the job rather than just rethrowing.
// This hook is called by BullMQ when a job fails.

export async function handleJobRetry(job: Job<PublishJobData>, error: Error): Promise<void> {
  const errorMsg = error.message;

  if (errorMsg.startsWith('TRANSIENT:429:')) {
    // Extract retry_after from error message (format: "TRANSIENT:429:retry_after X")
    const match = errorMsg.match(/retry_after (\d+)/);
    if (match) {
      const retryAfterSeconds = Number(match[1]);
      log('info', 'Scheduling retry-after delay', {
        jobId: job.id,
        retryAfterSeconds,
      });
      // Delay will be handled by BullMQ backoff
      return;
    }
  }

  log('warn', 'Job failed, will retry per backoff policy', {
    jobId: job.id,
    error: errorMsg,
    attempt: job.attemptsMade,
  });
}
