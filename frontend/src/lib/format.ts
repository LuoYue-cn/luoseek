import type { ChatAttachment, ChatMessage, ChatSummary } from '../types';

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function normalizeTimestamp(value: number | string | undefined): number {
  if (typeof value === 'number') {
    return value < 1e12 ? value * 1000 : value;
  }
  if (typeof value === 'string') {
    const numeric = Number(value);
    if (!Number.isNaN(numeric) && value.trim() !== '') {
      return numeric < 1e12 ? numeric * 1000 : numeric;
    }
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return Date.now();
}

export interface ChatGroup {
  label: string;
  chats: ChatSummary[];
}

export function groupChatsByDate(chats: ChatSummary[]): ChatGroup[] {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400_000;
  const startOf7Days = startOfToday - 7 * 86400_000;
  const startOf30Days = startOfToday - 30 * 86400_000;

  const sorted = [...chats].sort(
    (a, b) => normalizeTimestamp(b.updatedAt) - normalizeTimestamp(a.updatedAt),
  );

  const buckets: Record<string, ChatSummary[]> = {
    今天: [],
    昨天: [],
    '7天内': [],
    '30天内': [],
    更早: [],
  };

  for (const chat of sorted) {
    const ts = normalizeTimestamp(chat.updatedAt);
    if (ts >= startOfToday) buckets['今天'].push(chat);
    else if (ts >= startOfYesterday) buckets['昨天'].push(chat);
    else if (ts >= startOf7Days) buckets['7天内'].push(chat);
    else if (ts >= startOf30Days) buckets['30天内'].push(chat);
    else buckets['更早'].push(chat);
  }

  return Object.entries(buckets)
    .filter(([, list]) => list.length > 0)
    .map(([label, list]) => ({ label, chats: list }));
}

export function deriveChatTitle(text: string, attachments?: ChatAttachment[]): string {
  const first = text.trim().split(/(?<=[。！？!?])|\r?\n|(?<=\.)\s/, 1)[0];
  const title = first || attachments?.[0]?.name || '新对话';
  return Array.from(title).slice(0, 15).join('').trimEnd();
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function buildApiMessages(
  messages: ChatMessage[],
): Array<{ role: 'user' | 'assistant'; content: string }> {
  return messages
    .filter((m) => m.role === 'user' || (m.role === 'assistant' && m.content.trim().length > 0))
    .map((m) => {
      if (m.role === 'user' && m.attachments && m.attachments.length > 0) {
        const attachmentBlock = m.attachments
          .map((file) => `[附件: ${file.name}]\n\`\`\`\n${file.content}\n\`\`\``)
          .join('\n\n');
        const combined = m.content.trim()
          ? `${attachmentBlock}\n\n${m.content}`
          : attachmentBlock;
        return { role: 'user', content: combined };
      }
      return { role: m.role, content: m.content };
    });
}

/**
 * Converts LaTeX delimiters `\[ ... \]` and `\( ... \)` into `$$ ... $$` and `$ ... $`
 * outside fenced and inline code blocks so DeepSeek R1/V3 math renders reliably in remark-math.
 */
export function normalizeLatexDelimiters(markdown: string): string {
  const segments = markdown.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return segment
        .replace(/\\\[([\s\S]*?)\\\]/g, (_match, expr: string) => `\n$$\n${expr.trim()}\n$$\n`)
        .replace(/\\\(([\s\S]*?)\\\)/g, (_match, expr: string) => `$${expr.trim()}$`);
    })
    .join('');
}

export function readSearchInfo(raw: unknown): import('../types').SearchInfo | undefined {
  const data = raw as Partial<import('../types').SearchInfo> | null;
  if (!data || !['Keenable','Tavily'].includes(data.provider || '') || !Array.isArray(data.sources)) return;
  const sources = data.sources.filter(s => typeof s?.title === 'string' && typeof s.url === 'string' && /^https?:\/\//i.test(s.url)).slice(0,5);
  if (sources.length && data.provider) return {provider:data.provider, sources};
}

export function normalizeStoredMessages(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : generateId(),
      role: item.role === 'assistant' ? 'assistant' : 'user',
      content: typeof item.content === 'string' ? item.content : '',
      reasoning: typeof item.reasoning === 'string' ? item.reasoning : undefined,
      reasoningDurationMs:
        typeof item.reasoningDurationMs === 'number' ? item.reasoningDurationMs : undefined,
      model: typeof item.model === 'string' ? item.model : undefined,
      usedReasoning: typeof item.usedReasoning === 'boolean' ? item.usedReasoning : undefined,
      searchInfo: readSearchInfo(item.searchInfo),
      usedSearch: typeof item.usedSearch === 'boolean' ? item.usedSearch : undefined,
      attachments: Array.isArray(item.attachments) ? (item.attachments as ChatAttachment[]) : undefined,
      createdAt:
        typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
      error: typeof item.error === 'string' ? item.error : undefined,
    }));
}
