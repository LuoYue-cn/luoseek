import { readSearchInfo } from './format';
import type { SearchInfo, ChatRequestPayload } from '../types';
import { ApiError } from './api';

export interface StreamHandlers {
  onDelta: (update: { searchInfo?: SearchInfo; contentDelta?: string; reasoningDelta?: string; model?: string }) => void;
  signal?: AbortSignal;
}

/**
 * Splits inline `<think>...</think>` tags from streamed content chunks so both
 * DeepSeek `reasoning_content` and inline-tagged R1 providers render natively.
 */
class InlineThinkSplitter {
  private inThink = false;
  private carry = '';

  feed(chunk: string): { content: string; reasoning: string } {
    let text = this.carry + chunk;
    this.carry = '';
    let content = '';
    let reasoning = '';

    while (text.length > 0) {
      if (!this.inThink) {
        const openIdx = text.indexOf('<think>');
        if (openIdx !== -1) {
          content += text.slice(0, openIdx);
          text = text.slice(openIdx + 7);
          this.inThink = true;
        } else {
          const partial = this.matchPartialSuffix(text, '<think>');
          if (partial > 0) {
            content += text.slice(0, text.length - partial);
            this.carry = text.slice(text.length - partial);
          } else {
            content += text;
          }
          break;
        }
      } else {
        const closeIdx = text.indexOf('</think>');
        if (closeIdx !== -1) {
          reasoning += text.slice(0, closeIdx);
          text = text.slice(closeIdx + 8);
          this.inThink = false;
        } else {
          const partial = this.matchPartialSuffix(text, '</think>');
          if (partial > 0) {
            reasoning += text.slice(0, text.length - partial);
            this.carry = text.slice(text.length - partial);
          } else {
            reasoning += text;
          }
          break;
        }
      }
    }

    return { content, reasoning };
  }

  flush(): { content: string; reasoning: string } {
    const rest = this.carry;
    this.carry = '';
    if (!rest) return { content: '', reasoning: '' };
    return this.inThink ? { content: '', reasoning: rest } : { content: rest, reasoning: '' };
  }

  private matchPartialSuffix(text: string, tag: string): number {
    const maxLen = Math.min(text.length, tag.length - 1);
    for (let len = maxLen; len >= 1; len--) {
      if (text.endsWith(tag.slice(0, len))) {
        return len;
      }
    }
    return 0;
  }
}

export async function streamChatCompletion(
  payload: ChatRequestPayload,
  { onDelta, signal }: StreamHandlers,
): Promise<void> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream, application/json',
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (res.status===401) window.dispatchEvent(new Event('session-expired'));
  if (!res.ok) {
    let msg = `请求失败 (${res.status})`;
    try {
      const text = await res.text();
      if (text) {
        const parsed = JSON.parse(text) as { error?: string | { message?: string }; message?: string };
        if (typeof parsed.error === 'string' && parsed.error) msg = parsed.error;
        else if (parsed.error && typeof parsed.error === 'object' && parsed.error.message) {
          msg = parsed.error.message;
        } else if (typeof parsed.message === 'string' && parsed.message) {
          msg = parsed.message;
        } else {
          msg = text.slice(0, 200);
        }
      }
    } catch {
      // ignore parse failure
    }
    throw new ApiError(msg, res.status);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json') && !contentType.includes('text/event-stream')) {
    const data = (await res.json()) as {
      error?: string | { message?: string };
      model?: string;
      choices?: Array<{
        message?: { content?: string; reasoning_content?: string; reasoning?: string };
      }>;
    };
    if (data.error) {
      const msg = typeof data.error === 'string' ? data.error : data.error.message || '上游返回错误';
      throw new ApiError(msg, res.status);
    }
    const msgObj = data.choices?.[0]?.message;
    if (msgObj) {
      onDelta({
        contentDelta: msgObj.content || '',
        reasoningDelta: msgObj.reasoning_content || msgObj.reasoning || '',
        model: data.model,
      });
    }
    return;
  }

  if (!res.body) {
    throw new ApiError('响应流不可用', res.status);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  const thinkSplitter = new InlineThinkSplitter();
  let buffer = '';
  let finished = false;

  const processDataLine = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === '[DONE]') finished = true;
    if (!trimmed || finished) return;

    let parsed: {
      searchInfo?: unknown;
      error?: string | { message?: string };
      model?: string;
      choices?: Array<{
        delta?: {
          content?: string | null;
          reasoning_content?: string | null;
          reasoning?: string | null;
        };
        message?: {
          content?: string | null;
          reasoning_content?: string | null;
          reasoning?: string | null;
        };
      }>;
    };

    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }

    if (parsed.error) {
      const msg =
        typeof parsed.error === 'string'
          ? parsed.error
          : parsed.error.message || '流式响应返回错误';
      throw new ApiError(msg, 502);
    }

    const searchInfo = readSearchInfo(parsed.searchInfo);
    if (searchInfo && payload.search) onDelta({searchInfo});
    const choice = parsed.choices?.[0];
    if (!choice) return;

    const delta = choice.delta ?? choice.message;
    if (!delta) return;

    const directReasoning = delta.reasoning_content ?? delta.reasoning ?? '';
    const rawContent = delta.content ?? '';

    let contentDelta = '';
    let reasoningDelta = directReasoning;

    if (rawContent) {
      const split = thinkSplitter.feed(rawContent);
      contentDelta += split.content;
      reasoningDelta += split.reasoning;
    }

    if (contentDelta || reasoningDelta || parsed.model) {
      onDelta({
        contentDelta: contentDelta || undefined,
        reasoningDelta: reasoningDelta || undefined,
        model: parsed.model,
      });
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const dataStr = line.slice(5);
        processDataLine(dataStr);
      }
      if (finished) {
        void reader.cancel().catch(()=>{});
        break;
      }
    }

    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        if (line.startsWith('data:')) {
          processDataLine(line.slice(5));
        }
      }
    }

    const flushed = thinkSplitter.flush();
    if (flushed.content || flushed.reasoning) {
      onDelta({
        contentDelta: flushed.content || undefined,
        reasoningDelta: flushed.reasoning || undefined,
      });
    }
  } finally {
    reader.releaseLock();
  }
}
