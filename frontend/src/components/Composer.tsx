import { useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import { ChevronDown, FileText, Globe, Paperclip, X } from 'lucide-react';
import type { ChatAttachment, SiteSettings } from '../types';
import { formatFileSize, generateId } from '../lib/format';
import { DeepThinkIcon, SendArrowIcon, StopSquareIcon } from './Icons';

interface ComposerProps {
  settings: SiteSettings;
  value: string;
  onChange: (value: string) => void;
  attachments: ChatAttachment[];
  onAttachmentsChange: (next: ChatAttachment[]) => void;
  reasoning: boolean;
  onToggleReasoning: () => void;
  search: boolean;
  onToggleSearch: () => void;
  selectedModel: string;
  onSelectModel: (model: string) => void;
  loading?: boolean;
  isStreaming: boolean;
  centered?: boolean;
  onSubmit: () => void;
  onStop: () => void;
  onNotice?: (message: string) => void;
}

const MAX_ATTACHMENT_BYTES = 512 * 1024;

/**
 * Reuses the exact upstream DeepSeek composer DOM structure and CSS module classes from
 * reference/main.e6c5aea396.js (modules 5744, 78391, 28459) and reference/main.6316b97e88.css:
 * - .aaff8b8f (inputFullContainer)
 * - ._77cefa5 (inputWrapper) + ._974d5d0 (shadow) + ._1d5e44c (withFile) + ._4039df9 (dragging) + .focused
 * - ._020ab5b (belowInputWrapper)
 * - ._24fad49 (textareaAlignWrapper) > textarea._27c9245 + div.b13855df (textareaMirror)
 * - .ec4f5d61 (functionRow)
 *   - ._58b31c9 (functionRowLeftColumn) > .ds-toggle-button.ds-toggle-button--m.f79352dc
 *   - .bf38813a (functionRowRightColumn) > attach + send/stop button (._52c986b)
 */
export function Composer({
  settings,
  value,
  onChange,
  attachments,
  onAttachmentsChange,
  reasoning,
  onToggleReasoning,
  search,
  onToggleSearch,
  selectedModel,
  onSelectModel,
  loading,
  isStreaming,
  centered = false,
  onSubmit,
  onStop,
  onNotice,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);

  const searchEnabled = settings.searchEnabled;
  const canSend = (value.trim().length > 0 || attachments.length > 0) && !isStreaming && !loading;
  const modelOptions = settings.models.filter(Boolean);
  const mirrorText = `${value.length > 20000 ? value.slice(0, 20000) : value}\n`;

  const readFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const added: ChatAttachment[] = [];
    for (const file of files) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        onNotice?.(`文件「${file.name}」超过 512KB，已跳过`);
        continue;
      }
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const sampleLen = Math.min(bytes.length, 4096);
        let hasNull = false;
        for (let i = 0; i < sampleLen; i++) {
          if (bytes[i] === 0) {
            hasNull = true;
            break;
          }
        }
        if (hasNull) {
          onNotice?.(`暂仅支持纯文本/代码类附件，已跳过「${file.name}」`);
          continue;
        }
        const text = new TextDecoder('utf-8').decode(bytes);
        added.push({
          id: generateId(),
          name: file.name,
          size: file.size,
          type: file.type || 'text/plain',
          content: text,
        });
      } catch {
        onNotice?.(`读取「${file.name}」失败`);
      }
    }

    if (added.length > 0) {
      onAttachmentsChange([...attachments, ...added]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void readFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      void readFiles(e.dataTransfer.files);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  return (
    <div className="aaff8b8f w-full">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`_77cefa5 ${centered ? '_974d5d0' : '_3d616d3'} ${focused ? 'focused' : ''} ${
          dragging ? '_4039df9' : ''
        } ${attachments.length > 0 ? '_1d5e44c' : ''}`}
      >
        {/* Uploaded Attachment Chips */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-4 pt-3 pb-1">
            {attachments.map((file) => (
              <div
                key={file.id}
                className="inline-flex items-center gap-2 max-w-[220px] px-2.5 py-1.5 rounded-xl text-xs"
                style={{
                  backgroundColor: 'var(--dsw-alias-bg-layer-2)',
                  border: '1px solid var(--dsw-alias-border-l2)',
                }}
              >
                <FileText
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: 'var(--dsw-alias-brand-primary)' }}
                />
                <div className="min-w-0">
                  <div
                    className="truncate font-medium"
                    style={{ color: 'var(--dsw-alias-label-primary)' }}
                  >
                    {file.name}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--dsw-alias-label-tertiary)' }}>
                    {formatFileSize(file.size)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onAttachmentsChange(attachments.filter((item) => item.id !== file.id))
                  }
                  className="ls-action-icon-btn"
                  style={{ width: 20, height: 20 }}
                  title="移除附件"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Textarea + Mirror + Function Row (upstream ._020ab5b) */}
        <div className="_020ab5b">
          <div className="_24fad49">
            <textarea
              disabled={loading}
              ref={textareaRef}
              rows={2}
              value={value}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => onChange(e.currentTarget.value)}
              onKeyDown={handleKeyDown}
              autoComplete="off"
              placeholder={`给 ${settings.siteName || 'LuoSeek'} 发送消息`}
              className="_27c9245"
            />
            <div className="b13855df" aria-hidden="true">
              {mirrorText}
            </div>
          </div>

          <div className="ec4f5d61">
            <div className="_58b31c9 gap-2 flex-wrap">
              {/* DeepThink Toggle Button (upstream yW / yV -> .ds-toggle-button) */}
              <button
                type="button"
                onClick={onToggleReasoning}
                className={`ds-toggle-button ds-toggle-button--m f79352dc ${
                  reasoning ? 'ds-toggle-button--selected' : ''
                }`}
                title="切换深度思考模式"
              >
                <span className="ds-toggle-button__icon inline-flex items-center">
                  <DeepThinkIcon size={14} />
                </span>
                <span className="_6dbc175">深度思考</span>
              </button>

              {/* Web Search Toggle Button (upstream yY / yV -> .ds-toggle-button) */}
              <button
                type="button"
                disabled={!searchEnabled}
                onClick={onToggleSearch}
                className={`ds-toggle-button ds-toggle-button--m f79352dc ${
                  search && searchEnabled ? 'ds-toggle-button--selected' : ''
                } ${!searchEnabled ? 'ds-toggle-button--disabled' : ''}`}
                title={
                  searchEnabled
                    ? '将本轮问题发送至已配置的搜索服务'
                    : '管理员尚未配置搜索服务，暂不可用'
                }
              >
                <span className="ds-toggle-button__icon inline-flex items-center">
                  <Globe className="w-3.5 h-3.5" />
                </span>
                <span className="_6dbc175">联网搜索</span>
              </button>

              {/* Display label only */}
              {modelOptions.length > 0 && (
                <div className="relative inline-flex items-center">
                  <select
                    aria-label="选择展示名称" title="仅更改展示名称"
                    value={modelOptions.includes(selectedModel) ? selectedModel : modelOptions[0]}
                    onChange={(e) => onSelectModel(e.target.value)}
                    className="appearance-none pl-3 pr-7 h-[34px] rounded-full text-[13px] font-medium cursor-pointer max-w-[170px] truncate focus:outline-none"
                    style={{
                      backgroundColor: 'var(--dsw-alias-bg-layer-1)',
                      border: '1px solid var(--dsw-alias-border-l2)',
                      color: 'var(--dsw-alias-label-secondary)',
                    }}
                  >
                    {modelOptions.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-3.5 h-3.5 absolute right-2.5 pointer-events-none"
                    style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                  />
                </div>
              )}
            </div>

            <div className="bf38813a flex items-center gap-2 shrink-0 ml-auto">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".txt,.md,.markdown,.json,.csv,.tsv,.xml,.yaml,.yml,.html,.css,.js,.ts,.tsx,.jsx,.py,.go,.rs,.java,.c,.cpp,.h,.sh,.sql,.log,.ini,.toml,.env"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="ls-action-icon-btn"
                style={{ width: 34, height: 34, borderRadius: 9999 }}
                title="上传文本/代码附件（支持拖拽，单个最大 512KB）"
              >
                <Paperclip className="w-[18px] h-[18px]" />
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
                  className="_52c986b ls-send-btn"
                  title="停止生成"
                >
                  <StopSquareIcon size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={onSubmit}
                  className={`_52c986b ls-send-btn ${!canSend ? 'bd74640a' : ''}`}
                  title="发送 (Enter)"
                >
                  <SendArrowIcon size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
