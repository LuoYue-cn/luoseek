import { useState } from 'react';
import { AlertCircle, Check, Copy, FileText, Pencil, RefreshCw } from 'lucide-react';
import type { ChatMessage, SiteSettings, ThemeMode } from '../types';
import { formatFileSize } from '../lib/format';
import { BrandLogo } from './BrandLogo';
import { ChevronDownDsIcon, ChevronRightDsIcon, DeepThinkIcon } from './Icons';
import { MarkdownRenderer } from './MarkdownRenderer';

interface MessageItemProps {
  message: ChatMessage;
  settings: SiteSettings;
  theme: ThemeMode;
  isLast: boolean;
  isStreaming: boolean;
  canRegenerate: boolean;
  onEditSubmit: (messageId: string, nextContent: string) => void;
  onRegenerate: (messageId: string) => void;
}

/**
 * Reuses the exact upstream DeepSeek user & assistant message DOM structures and CSS module classes
 * from reference/main.e6c5aea396.js (modules 60056, 59316, 50644, 69400, 77762, 18716, 3793)
 * and reference/main.6316b97e88.css:
 * - User message: ._9663006 > .ds-message.d29f3d7d > .fbb737a4 + ._425ea0b > ._78e0558
 * - Assistant message: ._4f9bf79._43c05b5 (._d7dc56a8 when last) > .ds-message
 *   - Thinking block: ._74c0879 > ._245c867._34a54ec (._5ab5d64 / ._970ac5e / ._4d41763)
 *     + .e1675d8b.ds-think-content._767406f (.ddd26891._9b52f6c > .a510c7ce + ._9ecc93a + .ds-markdown)
 *   - Main content: .ds-markdown.ds-assistant-message-main-content
 *   - Action bar: ._965abe9 (._54866f7 always visible on last assistant message)
 */
export function MessageItem({
  message,
  settings,
  theme,
  isLast,
  isStreaming,
  canRegenerate,
  onEditSubmit,
  onRegenerate,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [expanded, setExpanded] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (message.role === 'user') {
    return (
      <div className="_9663006 group w-full">
        <div
          className="ds-message d29f3d7d flex flex-col items-end w-full"
          style={{ paddingBottom: 0 }}
        >
          {editing ? (
            <div
              className="_588c6b4 w-full max-w-[85%] rounded-2xl p-3"
              style={{
                backgroundColor: 'var(--dsw-specific-input-major)',
                border: '1px solid var(--dsw-alias-brand-primary)',
              }}
            >
              <textarea
                autoFocus
                rows={Math.min(8, Math.max(2, draft.split('\n').length))}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    const trimmed = draft.trim();
                    if (trimmed) {
                      setEditing(false);
                      onEditSubmit(message.id, trimmed);
                    }
                  } else if (e.key === 'Escape') {
                    setEditing(false);
                    setDraft(message.content);
                  }
                }}
                className="w-full resize-none bg-transparent text-[15px] leading-relaxed focus:outline-none border-0"
                style={{ color: 'var(--dsw-alias-label-primary)' }}
              />
              <div
                className="flex items-center justify-end gap-2 mt-2.5 pt-2"
                style={{ borderTop: '1px solid var(--dsw-alias-border-l1)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setDraft(message.content);
                  }}
                  className="px-3 py-1 rounded-lg text-xs font-medium border-0 bg-transparent cursor-pointer hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                  style={{ color: 'var(--dsw-alias-label-secondary)' }}
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={!draft.trim()}
                  onClick={() => {
                    const trimmed = draft.trim();
                    if (!trimmed) return;
                    setEditing(false);
                    onEditSubmit(message.id, trimmed);
                  }}
                  className="px-3.5 py-1 rounded-lg text-xs font-medium border-0 text-white cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
                >
                  发送
                </button>
              </div>
            </div>
          ) : (
            <>
              {message.attachments && message.attachments.length > 0 && (
                <div className="flex flex-wrap justify-end gap-1.5 mb-1.5 max-w-[85%]">
                  {message.attachments.map((file) => (
                    <div
                      key={file.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs"
                      style={{
                        backgroundColor: 'var(--dsw-alias-bg-layer-2)',
                        border: '1px solid var(--dsw-alias-border-l2)',
                        color: 'var(--dsw-alias-label-secondary)',
                      }}
                    >
                      <FileText
                        className="w-3.5 h-3.5"
                        style={{ color: 'var(--dsw-alias-brand-primary)' }}
                      />
                      <span className="truncate max-w-[180px]">{file.name}</span>
                      <span
                        className="text-[10px]"
                        style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                      >
                        {formatFileSize(file.size)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {message.content && <div className="fbb737a4">{message.content}</div>}

              {/* Upstream user message hover action row (._425ea0b > ._78e0558) */}
              <div className="_425ea0b justify-end mt-1">
                <div className="_78e0558 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="ls-action-icon-btn"
                    title="复制"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(message.content);
                      setEditing(true);
                    }}
                    className="ls-action-icon-btn"
                    title="编辑并重新发送"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // Assistant Message (upstream ua._4f9bf79 + ._43c05b5)
  const isActivelyThinking = isStreaming && message.usedReasoning === true && !message.content;
  const thinkingOpen = isActivelyThinking || expanded;
  const hasReasoning = message.usedReasoning === true && Boolean(message.reasoning?.trim());
  const seconds =
    typeof message.reasoningDurationMs === 'number' && message.reasoningDurationMs > 0
      ? Math.max(1, Math.round(message.reasoningDurationMs / 1000))
      : null;

  return (
    <div className={`_4f9bf79 _43c05b5 ${isLast ? 'd7dc56a8' : ''} w-full`}>
      <div className="ds-message flex items-start gap-3 w-full">
        <div className="mt-1 shrink-0">
          <BrandLogo logo={settings.logo} size={28} className="rounded-full" />
        </div>

        <div className="flex-1 min-w-0">
          {message.searchInfo ? (
            <details className="mb-2 text-[13px] leading-6">
              <summary className="cursor-pointer" style={{color:'var(--dsw-alias-label-secondary)'}}>
                已通过 {message.searchInfo.provider} 搜索 · {message.searchInfo.sources.length} 条来源
              </summary>
              <ol className="py-1">
                {message.searchInfo.sources.map((source, i) => (
                  <li key={i} className="truncate">
                    <a href={source.url} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline">
                      {i + 1}. {source.title || source.url}
                    </a>
                  </li>
                ))}
              </ol>
            </details>
          ) : message.usedSearch && isStreaming && !message.content && !hasReasoning ? (
            <div role="status" className="mb-2 text-[13px] text-blue-500">正在联网搜索…</div>
          ) : null}
          {/* Upstream DeepSeek Collapsible Thinking Block (m0._74c0879, mf._245c867, ml.e1675d8b) */}
          {(isActivelyThinking || hasReasoning) && (
            <div
              className="_74c0879 mb-2"
              style={
                {
                  '--collapsible-area-title-height': '34px',
                  '--group-title-sticky-base-top': '0px',
                  '--group-title-sticky-top': '0px',
                } as React.CSSProperties
              }
            >
              <div
                className="_245c867 _34a54ec"
                style={{ position: 'relative' }}
                onClick={() => !isActivelyThinking && setExpanded((prev) => !prev)}
                role="button"
                aria-expanded={thinkingOpen}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    !isActivelyThinking && setExpanded((prev) => !prev);
                  }
                }}
              >
                <div className="_5ab5d64">
                  <span className="_970ac5e inline-flex items-center">
                    <DeepThinkIcon size={16} />
                  </span>
                  <span className="_4d41763" aria-live="polite">
                    {isActivelyThinking ? (
                      <span className="ls-thinking-glow">正在思考</span>
                    ) : seconds ? `已思考（用时 ${seconds} 秒）` : '已思考'}
                  </span>
                  {!isActivelyThinking && (
                    <span className="inline-flex items-center">
                      {thinkingOpen ? <ChevronDownDsIcon size={14} /> : <ChevronRightDsIcon size={14} />}
                    </span>
                  )}
                </div>
              </div>

              {thinkingOpen && hasReasoning && (
                <div className="e1675d8b ds-think-content _767406f">
                  <div
                    className="ddd26891 _9b52f6c"
                    style={{ width: 16, height: 16, position: 'absolute', top: 10, left: 0 }}
                  >
                    <div className={`a510c7ce ${isActivelyThinking ? '' : '_0652043'}`} />
                  </div>
                  <div className="_9ecc93a" />
                  <MarkdownRenderer content={message.reasoning || ''} theme={theme} />
                </div>
              )}
            </div>
          )}

          {/* Upstream Assistant Main Markdown Content */}
          {message.content ? (
            <MarkdownRenderer
              content={message.content}
              theme={theme}
              className="ds-assistant-message-main-content"
            />
          ) : isStreaming && !hasReasoning && !isActivelyThinking ? (
            <div className="flex items-center gap-1.5 py-2.5">
              <span
                className="w-2 h-2 rounded-full ds-dot-1"
                style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
              />
              <span
                className="w-2 h-2 rounded-full ds-dot-2"
                style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
              />
              <span
                className="w-2 h-2 rounded-full ds-dot-3"
                style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
              />
            </div>
          ) : null}

          {/* Error Banner */}
          {message.error && (
            <div
              className="mt-2 flex items-start gap-2 px-3.5 py-2.5 rounded-xl text-[13.5px]"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.28)',
                color: 'var(--dsw-alias-state-error-primary)',
              }}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words">{message.error}</span>
            </div>
          )}

          {/* Upstream Action Bar (._965abe9 + ._54866f7 on last message) */}
          {!isStreaming && (message.content || message.error) && (
            <div
              className={`_965abe9 ${isLast ? '_54866f7' : ''} flex items-center gap-1 mt-2`}
              style={isLast ? { opacity: 1 } : undefined}
            >
              {message.content && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="ls-action-icon-btn"
                  title={copied ? '已复制' : '复制'}
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              )}

              {canRegenerate && (
                <button
                  type="button"
                  onClick={() => onRegenerate(message.id)}
                  className="ls-action-icon-btn"
                  title="重新生成"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              )}


            </div>
          )}
        </div>
      </div>
    </div>
  );
}
