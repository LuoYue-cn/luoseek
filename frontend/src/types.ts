export interface UserInfo {
  id: string | number;
  username: string;
  admin: boolean;
}

export interface SiteSettings {
  siteName: string;
  welcome: string;
  logo: string;
  registration: boolean;
  models: string[];
  searchEnabled: boolean;
}

export interface SessionData {
  setupRequired: boolean;
  user: UserInfo | null;
  settings: SiteSettings;
}

export interface AdminConfig extends SiteSettings {
  baseUrl: string;
  apiKeySet: boolean;
  model: string;
  reasoningModel: string;
  normalEffort: string;
  reasoningEffort: string;
  tavilyKeySet: boolean;
  keenableKeySet: boolean;
  searchPriority: 'tavily' | 'keenable';
  searchFallback: boolean;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  contextLength: number;
}

export interface AdminConfigUpdate extends Partial<Omit<AdminConfig, 'apiKeySet'>> {
  apiKey?: string;
}

export interface AdminUser {
  id: string | number;
  username: string;
  admin: boolean;
  disabled: boolean;
  requests: number;
  tokens: number;
  quota: number;
}

export interface ChatAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  content: string;
}

export interface SearchInfo {
  provider: 'Tavily' | 'Keenable';
  sources: { title: string; url: string }[];
}

export interface ChatMessage {
  searchInfo?: SearchInfo;
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  reasoningDurationMs?: number;
  model?: string;
  usedReasoning?: boolean;
  usedSearch?: boolean;
  attachments?: ChatAttachment[];
  createdAt: number;
  error?: string;
}

export interface ChatSummary {
  id: string;
  title: string;
  updatedAt: number | string;
}

export interface ChatDetail extends ChatSummary {
  messages: ChatMessage[];
}

export interface ChatRequestPayload {
  outline?: boolean;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  searchQuery?: string;
  reasoning?: boolean;
  search?: boolean;
}

export type ThemeMode = 'light' | 'dark';
