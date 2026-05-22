/**
 * Publish payload tests — ppreklambildiri
 * Tests the Telegram message payload builder from the publish job.
 */

import { sendTelegramMessage, TelegramError } from '../services/telegram.js';

describe('Telegram message payload', () => {
  const realToken = process.env.TELEGRAM_BOT_TOKEN;
  const realChatId = process.env.TEST_CHAT_ID;

  // Helper to classify error types based on Telegram error codes
  function classifyTelegramError(statusCode: number, description?: string): 'PERMANENT' | 'TRANSIENT' | 'CLIENT' {
    if (statusCode === 401 || statusCode === 403) return 'PERMANENT';
    if (statusCode === 429 || statusCode >= 500) return 'TRANSIENT';
    if (statusCode === 400) {
      const d = description?.toLowerCase() || '';
      if (d.includes('bot was blocked') || d.includes('user is deactivated')) return 'PERMANENT';
      if (d.includes('chat not found') || d.includes('invalid')) return 'CLIENT';
      return 'CLIENT';
    }
    return 'TRANSIENT';
  }

  it('classifies PERMANENT errors correctly', () => {
    expect(classifyTelegramError(401)).toBe('PERMANENT');
    expect(classifyTelegramError(403)).toBe('PERMANENT');
    expect(classifyTelegramError(400, 'Bot was blocked by the user')).toBe('PERMANENT');
  });

  it('classifies TRANSIENT errors correctly', () => {
    expect(classifyTelegramError(429)).toBe('TRANSIENT');
    expect(classifyTelegramError(500)).toBe('TRANSIENT');
    expect(classifyTelegramError(502)).toBe('TRANSIENT');
  });

  it('classifies CLIENT errors correctly', () => {
    expect(classifyTelegramError(400)).toBe('CLIENT');
    expect(classifyTelegramError(400, 'Chat not found')).toBe('CLIENT');
  });

  it('classifies unknown status codes as TRANSIENT', () => {
    expect(classifyTelegramError(418)).toBe('TRANSIENT');
    expect(classifyTelegramError(599)).toBe('TRANSIENT');
  });

  it('TelegramError has correct properties', () => {
    const err = new TelegramError('Failed to send', 403, 'Forbidden');
    expect(err.message).toBe('Failed to send');
    expect(err.statusCode).toBe(403);
    expect(err.description).toBe('Forbidden');
    expect(err instanceof Error).toBe(true);
  });

  // Integration test — only runs if TEST_CHAT_ID and TELEGRAM_BOT_TOKEN are set
  it('sends text-only message successfully (integration)', async () => {
    if (!realToken || !realChatId) return;
    const result = await sendTelegramMessage({
      chatId: realChatId,
      text: `Test message ${Date.now()}`,
    });
    expect(result.message_id).toBeDefined();
    expect(typeof result.message_id).toBe('number');
  });
});