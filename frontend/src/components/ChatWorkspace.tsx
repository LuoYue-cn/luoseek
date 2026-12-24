import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, Menu } from 'lucide-react';
import type {
  ChatAttachment,
  ChatMessage,
  ChatSummary,
  SiteSettings,
  ThemeMode,
  UserInfo,
} from '../types';
import { deleteChat, getChat, listChats, renameChat, saveChat } from '../lib/api';
import {
  buildApiMessages,
  deriveChatTitle,
  generateId,
  normalizeStoredMessages,
} from '../lib/format';
import { streamChatCompletion } from '../lib/stream';
import { BrandLogo } from './BrandLogo';
import { Composer } from './Composer';
import { NewChatIcon } from './Icons';
import { MessageItem } from './MessageItem';
import { Sidebar } from './Sidebar';

interface ChatWorkspaceProps {
  user: UserInfo;
  settings: SiteSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

/**
 * Main chat workspace strictly aligned with upstream DeepSeek Web layout extracted from
 * reference/main.e6c5aea396.js (modules 38638, 19225, 3280) and reference/main.6316b97e88.css:
 * - Root shell: .ds-theme > .cb86951c > .c3ecdb44 > (Sidebar + ._7780f2e > ._765a5cd)
 * - Welcome view: ._660ca72 > ._9a2f8e4 > ._5758a85 > ._6c7e7df + centered Composer
 * - Conversation view: sticky header + scrollable ._0632724 thread + docked bottom Composer
 */
export function ChatWorkspace({
  user,
  settings,
  theme,
  onToggleTheme,
  onOpenAdmin,
  onLogout,
}: ChatWorkspaceProps) {
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [reasoning, setReasoning] = useState(false);
  const [search, setSearch] = useState(false);
  const [selectedModel, setSelectedModel] = useState('');

  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false,
  );
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 767px)');
    const syncSidebar = () => setCollapsed(mobile.matches);
    mobile.addEventListener('change', syncSidebar);
    return () => mobile.removeEventListener('change', syncSidebar);
  }, []);

  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pinnedToBottomRef = useRef(true);
  const noticeTimerRef = useRef<number | null>(null);

  const selection = useRef(0);
  const currentId = useRef<string | null>(null);
  const deleted = useRef(new Set<string>());
  const renamed = useRef(new Map<string,string>());
  const writes = useRef(new Map<string,Promise<void>>());
  // Serialize changes to one conversation without delaying unrelated chats.
  const enqueue = useCallback(async (id:string, operation:()=>Promise<void>)=>{
    const previous = writes.current.get(id) ?? Promise.resolve();
    const task = previous.catch(()=>{}).then(operation);
    writes.current.set(id,task);
    try { await task; }
    finally { if(writes.current.get(id)===task) writes.current.delete(id); }
  },[]);
  useEffect(()=>()=> {
    selection.current++;
    abortRef.current?.abort();
    abortRef.current=null;
    if(noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
  },[]);

  const isStreaming = streamingMessageId !== null;
  const searchAvailable = settings.searchEnabled;

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 3500);
  }, []);

  useEffect(() => {
    if (!searchAvailable && search) {
      setSearch(false);
    }
  }, [searchAvailable, search]);

  const refreshChats = useCallback(async () => {
    try {
      const list = await listChats();
      setChats(Array.isArray(list) ? list : []);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : '加载对话列表失败');
    }
  }, [showNotice]);

  useEffect(() => {
    void refreshChats();
  }, [refreshChats]);

  // DeepSeek keyboard shortcut: Cmd/Ctrl + J to start a new chat
  const handleNewChat = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setStreamingMessageId(null);
    }
    selection.current++;
    currentId.current=null;
    setLoadingChat(false);
    setActiveChatId(null);
    setActiveTitle('');
    setMessages([]);
    setInput('');
    setAttachments([]);
    pinnedToBottomRef.current = true;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNewChat]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    if (pinnedToBottomRef.current) {
      scrollToBottom('auto');
    }
  }, [messages, scrollToBottom]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distance < 72;
    pinnedToBottomRef.current = atBottom;
    setShowScrollBottom(!atBottom && messages.length > 0);
  };

  const handleSelectChat = async (id: string) => {
    if (id === activeChatId && !loadingChat) return;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setStreamingMessageId(null);
    }
    const version=++selection.current;
    currentId.current=id;
    setInput('');
    setAttachments([]);
    setMessages([]);
    setActiveTitle(chats.find(c=>c.id===id)?.title || '');
    setLoadingChat(true);
    setActiveChatId(id);
    try {
      await writes.current.get(id)?.catch(()=>{});
      if(version!==selection.current) return;
      const detail = await getChat(id);
      if(version!==selection.current) return;
      setActiveTitle(renamed.current.get(id) || detail.title || '新对话');
      setMessages(normalizeStoredMessages(detail.messages));
      pinnedToBottomRef.current = true;
    } catch (err) {
      if(version!==selection.current) return;
      handleNewChat();
      showNotice(err instanceof Error ? err.message : '加载对话失败');
    } finally {
      if(version===selection.current) setLoadingChat(false);
    }
  };

  const handleRenameChat = async (id:string,title:string) => {
    try {
      await enqueue(id,async ()=>{
        if (deleted.current.has(id)) return;
        const updated=await renameChat(id,title);
        renamed.current.set(id,updated.title);
        if (currentId.current===id) setActiveTitle(updated.title);
        setChats(prev=>[updated,...prev.filter(c=>c.id!==id)]);
      });
    } catch(err) {
      showNotice(err instanceof Error?err.message:'重命名失败');
    }
  };

  const handleDeleteChat = async (id:string) => {
    if (deleted.current.has(id)) return;
    deleted.current.add(id);
    try {
      await enqueue(id,()=>deleteChat(id));
      renamed.current.delete(id);
      setChats(prev=>prev.filter(c=>c.id!==id));
      if (currentId.current===id) handleNewChat();
    } catch(err) {
      deleted.current.delete(id);
      showNotice(err instanceof Error?err.message:'删除失败');
    }
  };

  const persistChat = useCallback(
    async (id:string,title:string,nextMessages:ChatMessage[])=>{
      try {
        await enqueue(id,async ()=>{
          if (deleted.current.has(id)) return;
          const latestTitle=renamed.current.get(id) || title;
          await saveChat(id,{title:latestTitle,messages:nextMessages});
          const updated={id,title:latestTitle,updatedAt:Date.now()};
          setChats(prev=>[updated,...prev.filter(c=>c.id!==id)]);
        });
      } catch(err) {
        showNotice(err instanceof Error?err.message:'保存对话失败');
      }
    },[enqueue,showNotice],
  );

  const runCompletion = useCallback(
    async (chatId: string, title: string, baseMessages: ChatMessage[]) => {
      const assistantId = generateId();
      const assistantMessage: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        reasoning: '',
        usedReasoning: reasoning,
        usedSearch: search && searchAvailable,
        createdAt: Date.now(),
      };

      let workingMessages = [...baseMessages, assistantMessage];
      setMessages(workingMessages);
      setStreamingMessageId(assistantId);
      pinnedToBottomRef.current = true;

      // Save user turn immediately so nothing is lost on refresh
      void persistChat(chatId, title, baseMessages);

      const controller = new AbortController();
      abortRef.current = controller;

      let searchInfo: ChatMessage['searchInfo'];
      let accContent = '';
      let prefix = '';
      let readingOutline = true;
      let accReasoning = '';
      const reasoningStartMs = reasoning ? Date.now() : null;
      let reasoningDurationMs: number | undefined;
      let errorText: string | undefined;

      try {
        await streamChatCompletion(
          {
            messages: buildApiMessages(baseMessages),
            outline: reasoning,
            searchQuery: search && searchAvailable ? baseMessages[baseMessages.length - 1]?.content : undefined,
            reasoning,
            search: search && searchAvailable,
          },
          {
            signal: controller.signal,
            onDelta: ({ contentDelta, reasoningDelta, searchInfo: result }) => {
              if (abortRef.current!==controller || controller.signal.aborted) return;
              if (result && !searchInfo) searchInfo = result;
              if (reasoning && reasoningDelta && readingOutline && !accContent && !prefix) {
                accReasoning += reasoningDelta;
              }
              if (contentDelta && readingOutline) {
                prefix += contentDelta;
                const text = prefix.trimStart();
                if ('<outline>'.startsWith(text) && text.length < 9) return;
                if (text.startsWith('<outline>')) {
                  const end=text.indexOf('</outline>');
                  if (end < 0 && (!reasoning || text.length < 4096)) {
                    if (reasoning) accReasoning=text.slice(9).replace(/<\/?(?:o(?:u(?:t(?:l(?:i(?:n(?:e)?)?)?)?)?)?)?$/, '');
                    contentDelta='';
                  } else {
                    accReasoning=!reasoning || end<0?'':text.slice(9,end).trim();
                    contentDelta=text.slice(end<0?9:end+10).trimStart();
                    readingOutline=false;
                  }
                } else {
                  contentDelta=prefix;
                  readingOutline=false;
                }
                if (!readingOutline) prefix='';
              }
              if (contentDelta) {
                if (!accContent && accReasoning) contentDelta=contentDelta.trimStart();
                if (contentDelta && reasoningStartMs !== null && reasoningDurationMs === undefined) {
                  reasoningDurationMs = Date.now() - reasoningStartMs;
                }
                accContent += contentDelta;
              }

              const updatedAssistant: ChatMessage = {
                ...assistantMessage,
                searchInfo,
                content: accContent,
                reasoning: accReasoning || undefined,
                reasoningDurationMs,
              };
              workingMessages = [...baseMessages, updatedAssistant];
              setMessages(workingMessages);
            },
          },
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          // User stopped generation
        } else {
          errorText = err instanceof Error ? err.message : '生成回复失败';
        }
      } finally {
        if (reasoningStartMs !== null && reasoningDurationMs === undefined) {
          reasoningDurationMs = Date.now() - reasoningStartMs;
        }
        const stillHere = abortRef.current === controller;
        if (stillHere) {
          abortRef.current = null;
          setStreamingMessageId(null);
        }
        if (prefix && !accContent && !controller.signal.aborted) {
          accContent = !reasoning && prefix.trimStart().startsWith('<outline>') ? '' : prefix.trimStart().replace(/^<outline>/, '');
          accReasoning = '';
        }
        if (!accContent.trim() && !errorText) {
          errorText=controller.signal.aborted?'已停止生成':'模型未返回正文，请重试或检查模型参数。';
        }
        const finalAssistant: ChatMessage = {
          ...assistantMessage,
          searchInfo,
          content: accContent,
          reasoning: accReasoning || undefined,
          reasoningDurationMs,
          error: errorText,
        };
        const finalMessages =
          finalAssistant.content || finalAssistant.reasoning || finalAssistant.error
            ? [...baseMessages, finalAssistant]
            : baseMessages;
        const finalTitle = renamed.current.get(chatId) || title;
        if (stillHere) {
          setMessages(finalMessages);
          setActiveTitle(finalTitle);
        }
        await persistChat(chatId, finalTitle, finalMessages);
      }
    },
    [persistChat, reasoning, search, searchAvailable],
  );

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleSubmit = () => {
    const trimmed = input.trim();
    if ((!trimmed && attachments.length === 0) || isStreaming || loadingChat) return;

    const chatId = activeChatId || generateId();
    const title = activeChatId && activeTitle ? activeTitle : deriveChatTitle(trimmed, attachments);

    if (!activeChatId) {
      currentId.current=chatId;
      setActiveChatId(chatId);
      setActiveTitle(title);
    }

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: trimmed,
      attachments: attachments.length > 0 ? [...attachments] : undefined,
      createdAt: Date.now(),
    };

    const nextBase = [...messages, userMsg];
    setInput('');
    setAttachments([]);
    void runCompletion(chatId, title, nextBase);
  };

  const handleEditSubmit = (messageId: string, nextContent: string) => {
    if (isStreaming || loadingChat) return;
    const idx = messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;

    const target = messages[idx];
    const updatedUser: ChatMessage = {
      ...target,
      content: nextContent,
      createdAt: Date.now(),
    };
    const nextBase = [...messages.slice(0, idx), updatedUser];
    const chatId = activeChatId || generateId();
    const title = activeTitle || deriveChatTitle(nextContent, target.attachments);
    setActiveChatId(chatId);
    setActiveTitle(title);
    void runCompletion(chatId, title, nextBase);
  };

  const handleRegenerate = (assistantMessageId: string) => {
    if (isStreaming || loadingChat) return;
    const idx = messages.findIndex((m) => m.id === assistantMessageId);
    if (idx <= 0) return;

    const nextBase = messages.slice(0, idx);
    const chatId = activeChatId || generateId();
    const title = activeTitle || '新对话';
    void runCompletion(chatId, title, nextBase);
  };

  const isEmpty = messages.length === 0 && !loadingChat;
  const siteName = settings.siteName || 'LuoSeek';
  const welcomeText = settings.welcome || '今天有什么可以帮你？';

  return (
    <div className="ds-theme h-full w-full relative">
      <div className="cb86951c">
        <div className="c3ecdb44">
          <Sidebar
            settings={settings}
            user={user}
            chats={chats}
            activeChatId={activeChatId}
            collapsed={collapsed}
            theme={theme}
            onSetCollapsed={setCollapsed}
            onNewChat={handleNewChat}
            onSelectChat={(id) => void handleSelectChat(id)}
            onRenameChat={handleRenameChat}
            onDeleteChat={handleDeleteChat}
            onToggleTheme={onToggleTheme}
            onOpenAdmin={onOpenAdmin}
            onLogout={onLogout}
          />

          {/* Main Workspace Area (upstream EE.iW ._7780f2e > EE.iV ._765a5cd) */}
          <div className="_7780f2e">
            <div className="_765a5cd" style={{ backgroundColor: 'var(--dsw-alias-bg-base)' }}>
              {/* Top Header Bar (mobile menu + active chat title) */}
              <header
                className="shrink-0 h-[52px] flex items-center justify-between px-4 z-10 relative"
                style={{ backgroundColor: 'var(--dsw-alias-bg-base)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setCollapsed(false)}
                    className="md:hidden ls-action-icon-btn"
                    title="打开侧边栏"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                </div>

                {!isEmpty && (
                  <div
                    className="text-[14px] font-medium truncate max-w-[60%] text-center"
                    style={{ color: 'var(--dsw-alias-label-primary)' }}
                  >
                    {activeTitle || siteName}
                  </div>
                )}

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleNewChat}
                    className="md:hidden ls-action-icon-btn"
                    title="开启新对话"
                  >
                    <NewChatIcon size={18} />
                  </button>
                </div>
              </header>

              {/* Subtle Toast Notification */}
              {notice && (
                <div
                  className="fixed top-4 left-1/2 -translate-x-1/2 z-[1200] px-4 py-2 rounded-xl text-[13px] shadow-lg"
                  style={{
                    backgroundColor: 'var(--dsw-alias-bg-layer-3)',
                    border: '1px solid var(--dsw-alias-border-l2)',
                    color: 'var(--dsw-alias-label-primary)',
                  }}
                >
                  {notice}
                </div>
              )}

              {isEmpty ? (
                /* Upstream Welcome Screen (xW._660ca72 > ._9a2f8e4 > ._5758a85 > ._6c7e7df) */
                <div className="flex-1 flex flex-col justify-center items-center px-4 pb-12 overflow-y-auto">
                  <div className="_9a2f8e4" style={{ padding: '0 16px 32px' }}>
                    <div className="_5758a85 w-full flex flex-col items-center">
                      <div className="_6c7e7df gap-3">
                        <BrandLogo logo={settings.logo} size={40} className="ce41ed1b" />
                        <span>{welcomeText}</span>
                      </div>
                    </div>

                    <div className="w-full max-w-[768px] mt-2">
                      <Composer
                        settings={settings}
                        value={input}
                        onChange={setInput}
                        attachments={attachments}
                        onAttachmentsChange={setAttachments}
                        reasoning={reasoning}
                        onToggleReasoning={() => setReasoning((prev) => !prev)}
                        search={search}
                        onToggleSearch={() => setSearch((prev) => !prev)}
                        selectedModel={selectedModel}
                        onSelectModel={setSelectedModel}
                        loading={loadingChat}
                        isStreaming={isStreaming}
                        centered
                        onSubmit={handleSubmit}
                        onStop={handleStop}
                        onNotice={showNotice}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                /* Active Conversation Thread + Docked Composer */
                <>
                  <div
                    ref={scrollRef}
                    onScroll={handleScroll}
                    className="flex-1 overflow-y-auto min-h-0"
                  >
                    <div className="_0632724 py-4 pb-10 space-y-6">
                      {loadingChat ? (
                        <div
                          className="py-16 text-center text-sm"
                          style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                        >
                          正在加载对话...
                        </div>
                      ) : (
                        messages.map((msg, idx) => (
                          <MessageItem
                            key={msg.id}
                            message={msg}
                            settings={settings}
                            theme={theme}
                            isLast={idx === messages.length - 1}
                            isStreaming={msg.id === streamingMessageId}
                            canRegenerate={msg.role === 'assistant' && !isStreaming}
                            onEditSubmit={handleEditSubmit}
                            onRegenerate={handleRegenerate}
                          />
                        ))
                      )}
                    </div>
                  </div>

                  {/* Docked Bottom Composer Container */}
                  <div className="shrink-0 relative px-4 pb-3 pt-2">
                    {showScrollBottom && (
                      <button
                        type="button"
                        onClick={() => {
                          pinnedToBottomRef.current = true;
                          setShowScrollBottom(false);
                          scrollToBottom('smooth');
                        }}
                        className="absolute -top-11 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full flex items-center justify-center shadow-md cursor-pointer transition-transform hover:scale-105"
                        style={{
                          backgroundColor: 'var(--dsw-alias-bg-layer-2)',
                          border: '1px solid var(--dsw-alias-border-l2)',
                          color: 'var(--dsw-alias-label-primary)',
                        }}
                        title="回到底部"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    )}

                    <div className="max-w-[768px] mx-auto">
                      <Composer
                        settings={settings}
                        value={input}
                        onChange={setInput}
                        attachments={attachments}
                        onAttachmentsChange={setAttachments}
                        reasoning={reasoning}
                        onToggleReasoning={() => setReasoning((prev) => !prev)}
                        search={search}
                        onToggleSearch={() => setSearch((prev) => !prev)}
                        selectedModel={selectedModel}
                        onSelectModel={setSelectedModel}
                        loading={loadingChat}
                        isStreaming={isStreaming}
                        onSubmit={handleSubmit}
                        onStop={handleStop}
                        onNotice={showNotice}
                      />
                      <div
                        className="text-center text-[11px] mt-2 select-none"
                        style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                      >
                        内容由 AI 生成，请仔细甄别
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
