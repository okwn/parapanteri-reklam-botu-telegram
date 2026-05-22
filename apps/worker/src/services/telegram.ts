// ─── Error Type ─────────────────────────────────────────────────────────────

export class TelegramError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly description?: string,
    public readonly retryAfterMs?: number,
    public readonly isNetworkError = false
  ) {
    super(message);
    this.name = 'TelegramError';
  }
}

// ─── Types ───────────────────────────────────────────────────────────────────

interface SendMessageOptions {
  chatId: string;
  text: string;
  mediaFileId?: string;
  mediaType?: 'IMAGE' | 'VIDEO' | 'DOCUMENT';
  buttonText?: string;
  buttonUrl?: string;
  parseMode?: 'None' | 'Markdown' | 'HTML';
}

interface SendResult {
  message_id: number;
}

type TelegramMethod = 'sendMessage' | 'sendPhoto' | 'sendVideo' | 'sendDocument';

// ─── Payload Builder ─────────────────────────────────────────────────────────

function buildPayload(options: SendMessageOptions): { method: TelegramMethod; payload: Record<string, unknown> } {
  const { chatId, text, mediaFileId, mediaType, buttonText, buttonUrl, parseMode } = options;

  const payload: Record<string, unknown> = { chat_id: chatId };
  let method: TelegramMethod = 'sendMessage';

  if (mediaFileId && mediaType) {
    const mediaKey = mediaType === 'IMAGE' ? 'photo' : mediaType === 'VIDEO' ? 'video' : 'document';
    method = mediaType === 'IMAGE' ? 'sendPhoto' : mediaType === 'VIDEO' ? 'sendVideo' : 'sendDocument';
    payload[mediaKey] = mediaFileId;
    payload.caption = text;
  } else {
    payload.text = text;
  }

  if (parseMode && parseMode !== 'None') {
    payload.parse_mode = parseMode;
  }

  if (buttonText && buttonUrl) {
    payload.reply_markup = JSON.stringify({
      inline_keyboard: [[{ text: buttonText, url: buttonUrl }]],
    });
  }

  return { method, payload };
}

// ─── API Call ───────────────────────────────────────────────────────────────

export async function sendTelegramMessage(options: SendMessageOptions): Promise<SendResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new TelegramError('TELEGRAM_BOT_TOKEN not configured', 0);

  const { method, payload } = buildPayload(options);
  const url = `https://api.telegram.org/bot${token}/${method}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    // Network error (DNS, ECONNRESET, timeout)
    const networkErr = new TelegramError(
      `Network error: ${err instanceof Error ? err.message : String(err)}`,
      0,
      undefined,
      undefined,
      true
    );
    throw networkErr;
  }

  // Handle rate limiting (429) with retry_after
  if (response.status === 429) {
    const body = await response.text();
    const retryAfterMatch = body.match(/"retry_after"\s*:\s*(\d+)/);
    const retryAfter = retryAfterMatch ? Number(retryAfterMatch[1]) : 60;
    throw new TelegramError(
      `Telegram rate limited: retry_after ${retryAfter}`,
      429,
      body,
      retryAfter * 1000
    );
  }

  // Handle all other errors
  if (!response.ok) {
    let errorBody = '';
    try {
      const json = await response.json() as { description?: string };
      errorBody = json.description ?? await response.text();
    } catch {
      errorBody = await response.text();
    }

    throw new TelegramError(
      `Telegram API error ${response.status}: ${errorBody}`,
      response.status,
      errorBody
    );
  }

  const result = await response.json() as { result: { message_id: number } };
  return { message_id: result.result.message_id };
}

// ─── Parse Mode Validation ───────────────────────────────────────────────────

export function validateParseMode(text: string, parseMode: 'None' | 'Markdown' | 'HTML'): string | null {
  if (parseMode === 'None' || !parseMode) return null;

  if (parseMode === 'Markdown') {
    const boldOpen = (text.match(/\*/g) || []).length;
    if (boldOpen % 2 !== 0) return 'Unbalanced Markdown bold markers (*...*)';
  }

  if (parseMode === 'HTML') {
    const tagPattern = /<(\/?)([\w]+)[^>]*>/g;
    const stack: string[] = [];
    let match;
    while ((match = tagPattern.exec(text)) !== null) {
      const [, isClose, tag] = match;
      if (isClose) {
        if (stack.length === 0 || stack[stack.length - 1] !== tag) {
          return `Unbalanced HTML closing tag </${tag}>`;
        }
        stack.pop();
      } else {
        if (!['br', 'hr', 'img'].includes(tag.toLowerCase())) {
          stack.push(tag);
        }
      }
    }
    if (stack.length > 0) {
      return `Unclosed HTML tags: <${stack.join('>, <')}>`;
    }
  }

  return null;
}
