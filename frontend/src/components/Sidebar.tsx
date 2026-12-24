import { useMemo, useState } from 'react';
import {
  Check,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { ChatSummary, SiteSettings, ThemeMode, UserInfo } from '../types';
import { groupChatsByDate } from '../lib/format';
import { BrandLogo } from './BrandLogo';
import { NewChatIcon, TrashDsIcon } from './Icons';

interface SidebarProps {
  settings: SiteSettings;
  user: UserInfo;
  chats: ChatSummary[];
  activeChatId: string | null;
  collapsed: boolean;
  theme: ThemeMode;
  onSetCollapsed: (collapsed: boolean) => void;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onRenameChat: (id: string, title: string) => Promise<void>;
  onDeleteChat: (id: string) => Promise<void>;
  onToggleTheme: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

/**
 * Reuses the exact upstream DeepSeek sidebar DOM hierarchy and CSS module classes extracted from
 * reference/main.e6c5aea396.js (modules 91164, 63864, 60118, 92266, 30722, 57908, 28418)
 * and reference/main.6316b97e88.css:
 * - Outer container: .dc04ec1d (.a02af2e6 when collapsed)
 * - Mobile overlay backdrop: ._4cbcd96 (._7d10bb1 when collapsed)
 * - Collapsed floating rail: .ca6d4be1._5a20a69 (._70b689f when expanded)
 * - Expanded panel: .b8812f16.a2f3d50e (._70b689f when collapsed)
 *   - Header: ._262baab -> brand (.e066abb8) + right icons (._23e1c55)
 *   - New Chat button: ._5a8ac7a (._1c42ad7 icon)
 *   - Date group sticky label: .f3d18f6a
 *   - Session item: ._546d736 (.b64fb9ae when active)
 *   - Profile footer: ._2afd28d (._9d8da05 username)
 */
export function Sidebar({
  settings,
  user,
  chats,
  activeChatId,
  collapsed,
  theme,
  onSetCollapsed,
  onNewChat,
  onSelectChat,
  onRenameChat,
  onDeleteChat,
  onToggleTheme,
  onOpenAdmin,
  onLogout,
}: SidebarProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return chats;
    return chats.filter((chat) => chat.title.toLowerCase().includes(q));
  }, [chats, searchQuery]);

  const groups = useMemo(() => groupChatsByDate(filteredChats), [filteredChats]);
  const siteName = settings.siteName || 'LuoSeek';

  const isMobileViewport = () =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;

  const handleSelect = (id: string) => {
    onSelectChat(id);
    if (isMobileViewport()) onSetCollapsed(true);
  };

  const handleNewChat = () => {
    onNewChat();
    if (isMobileViewport()) onSetCollapsed(true);
  };

  const startRename = (chat: ChatSummary) => {
    setConfirmDeleteId(null);
    setEditingId(chat.id);
    setEditingTitle(chat.title);
  };

  const commitRename = async () => {
    if (!editingId) return;
    const trimmed = editingTitle.trim();
    const targetId = editingId;
    setEditingId(null);
    if (trimmed) {
      await onRenameChat(targetId, trimmed);
    }
  };

  return (
    <>
      <div className={`dc04ec1d ${collapsed ? 'a02af2e6' : ''}`}>
        {/* Collapsed Floating Header Rail (upstream bt / mod 30722) */}
        {collapsed && (
          <div className="ca6d4be1 _5a20a69">
            <button
              type="button"
              onClick={() => onSetCollapsed(false)}
              className="_6acebc2 border-0 bg-transparent p-0 cursor-pointer flex items-center justify-center"
              title={`展开 ${siteName} 侧边栏`}
            >
              <BrandLogo logo={settings.logo} size={26} />
            </button>
            <div className="e5bf614e flex items-center gap-1 ml-2">
              <button
                type="button"
                onClick={() => onSetCollapsed(false)}
                className="_4f3769f ls-action-icon-btn"
                title="展开侧边栏"
              >
                <PanelLeftOpen className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={handleNewChat}
                className="_4f3769f ls-action-icon-btn"
                title="开启新对话"
              >
                <NewChatIcon size={17} />
              </button>
            </div>
          </div>
        )}

        {/* Expanded Sidebar Panel (upstream S8 / mod 63864) */}
        <div
          className={`b8812f16 a2f3d50e ${collapsed ? '_70b689f' : ''}`}
          style={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            padding: '0 10px 10px 10px',
            backgroundColor: 'var(--dsw-specific-sidebar-fill)',
          }}
        >
          {/* Top Brand + Controls (upstream bz / mod 60118) */}
          <div className="_262baab">
            <button
              type="button"
              onClick={handleNewChat}
              className="e066abb8 border-0 bg-transparent p-0 flex items-center gap-2 min-w-0 text-left"
              style={{ width: 'auto', height: '28px' }}
              title={siteName}
            >
              <BrandLogo logo={settings.logo} size={26} />
              <span
                className="font-bold text-[17px] tracking-tight truncate"
                style={{ color: 'var(--dsw-alias-label-primary)' }}
              >
                {siteName}
              </span>
            </button>

            <div className="_23e1c55" style={{ gap: '4px' }}>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  if (searchOpen) setSearchQuery('');
                }}
                className="d05a0287 ls-action-icon-btn"
                title="搜索历史对话"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onSetCollapsed(true)}
                className="_7d1f5e2 ls-action-icon-btn"
                title="收起侧边栏"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* New Chat Pill Button (upstream bW / mod 92266) */}
          <div className="mb-2.5 shrink-0">
            <button
              type="button"
              onClick={handleNewChat}
              className="_5a8ac7a w-full flex items-center justify-center gap-2 relative"
              style={{ width: '100%' }}
            >
              <span className="_1c42ad7 inline-flex items-center">
                <NewChatIcon size={16} />
              </span>
              <span>开启新对话</span>
            </button>
          </div>

          {/* Inline Search Input (toggled via header search button or always accessible) */}
          {searchOpen && (
            <div className="mb-2.5 shrink-0">
              <div className="relative flex items-center">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 pointer-events-none"
                  style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索历史对话..."
                  className="w-full pl-8 pr-7 py-1.5 text-[13px] rounded-xl focus:outline-none"
                  style={{
                    backgroundColor: 'var(--dsw-alias-bg-layer-1)',
                    border: '1px solid var(--dsw-alias-border-l2)',
                    color: 'var(--dsw-alias-label-primary)',
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 p-0.5 bg-transparent border-0 cursor-pointer"
                    style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Chat History Scroll List (upstream bP / mod 57908 & 28418) */}
          <div className="flex-1 overflow-y-auto min-h-0 pr-0.5 space-y-3">
            {groups.length === 0 ? (
              <div
                className="px-3 py-8 text-center text-xs"
                style={{ color: 'var(--dsw-alias-label-tertiary)' }}
              >
                {searchQuery ? '没有匹配的对话记录' : '暂无历史对话'}
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.label}>
                  <div className="f3d18f6a" style={{ top: 0 }}>
                    {group.label}
                  </div>
                  <div className="space-y-0.5 mt-1">
                    {group.chats.map((chat) => {
                      const isActive = chat.id === activeChatId;
                      const isEditing = chat.id === editingId;
                      const isConfirmingDelete = chat.id === confirmDeleteId;

                      return (
                        <div
                          key={chat.id}
                          className={`group _546d736 ls-chat-item ${isActive ? 'b64fb9ae' : ''}`}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void commitRename();
                                if (e.key === 'Escape') setEditingId(null);
                              }}
                              onBlur={() => void commitRename()}
                              className="w-full text-[13px] px-2 py-0.5 rounded-lg focus:outline-none"
                              style={{
                                backgroundColor: 'var(--dsw-alias-bg-base)',
                                border: '1px solid var(--dsw-alias-brand-primary)',
                                color: 'var(--dsw-alias-label-primary)',
                              }}
                            />
                          ) : isConfirmingDelete ? (
                            <div className="flex items-center justify-between gap-2 w-full text-xs">
                              <span style={{ color: 'var(--dsw-alias-state-error-primary)' }}>
                                确认删除？
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    void onDeleteChat(chat.id);
                                  }}
                                  className="p-1 rounded-md border-0 cursor-pointer text-white"
                                  style={{ backgroundColor: 'var(--dsw-alias-state-error-primary)' }}
                                  title="确认删除"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="ls-action-icon-btn"
                                  style={{ width: 22, height: 22 }}
                                  title="取消"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSelect(chat.id)}
                                className="c08e6e93 flex-1 min-w-0 text-left bg-transparent border-0 p-0 truncate cursor-pointer text-[14px]"
                                style={{ color: 'inherit' }}
                                title={chat.title}
                              >
                                {chat.title || '新对话'}
                              </button>
                              <div
                                className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                                  isActive
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    startRename(chat);
                                  }}
                                  className="ls-action-icon-btn"
                                  style={{ width: 24, height: 24 }}
                                  title="重命名"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmDeleteId(chat.id);
                                  }}
                                  className="ls-action-icon-btn hover:!text-rose-500"
                                  style={{ width: 24, height: 24 }}
                                  title="删除"
                                >
                                  <TrashDsIcon size={13} />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Bottom Utility & User Profile Footer (upstream S6 / mod 63864) */}
          <div
            className="pt-2 mt-1 shrink-0 space-y-1"
            style={{ borderTop: '1px solid var(--dsw-alias-border-l1)' }}
          >
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleTheme}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border-0 bg-transparent text-[13px] cursor-pointer transition-colors hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                style={{ color: 'var(--dsw-alias-label-secondary)' }}
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                <span>{theme === 'dark' ? '浅色' : '深色'}</span>
              </button>

              {user.admin && (
                <button
                  type="button"
                  onClick={() => {
                    if (isMobileViewport()) onSetCollapsed(true);
                    onOpenAdmin();
                  }}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border-0 text-[13px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: 'var(--dsw-alias-button-ghost-active-fill)',
                    color: 'var(--dsw-alias-brand-text)',
                  }}
                >
                  <Settings className="w-4 h-4" />
                  <span>管理后台</span>
                </button>
              )}
            </div>

            <div
              className="_2afd28d flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl"
              style={{ color: 'var(--dsw-alias-label-primary)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-7 h-7 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0 uppercase"
                  style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
                >
                  {user.username.slice(0, 1)}
                </div>
                <div className="_9d8da05 min-w-0">
                  <div className="text-[13.5px] font-medium truncate">{user.username}</div>
                  {user.admin && (
                    <div
                      className="text-[11px] leading-tight"
                      style={{ color: 'var(--dsw-alias-brand-text)' }}
                    >
                      管理员
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                className="_39cc453 ls-action-icon-btn hover:!text-rose-500"
                style={{ marginRight: 0 }}
                title="退出登录"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Backdrop (upstream ._4cbcd96 / ._7d10bb1) */}
      <div
        className={`_4cbcd96 ${collapsed ? '_7d10bb1' : ''}`}
        onClick={() => onSetCollapsed(true)}
        aria-hidden="true"
      />
    </>
  );
}
