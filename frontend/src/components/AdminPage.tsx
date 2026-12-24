import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Cpu,
  FlaskConical,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Sliders,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { AdminConfig, AdminUser, ThemeMode, UserInfo } from '../types';
import {
  getAdminConfig,
  getAdminUsers,
  patchAdminUser,
  testAdminConnection,
  updateAdminConfig,
} from '../lib/api';
import { formatNumber } from '../lib/format';
import { UserDialog, type UserAction } from './UserDialog';
import { BrandLogo } from './BrandLogo';

interface AdminPageProps {
  user: UserInfo;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackToChat: () => void;
  onConfigSaved: () => Promise<void>;
}

type AdminTab = 'api' | 'params' | 'brand' | 'users';

export function AdminPage({
  user,
  theme,
  onToggleTheme,
  onBackToChat,
  onConfigSaved,
}: AdminPageProps) {
  const [tab, setTab] = useState<AdminTab>('api');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Editable config fields
  const [baseUrl, setBaseUrl] = useState('https://api.deepseek.com/v1');
  const [apiKey, setApiKey] = useState('');
  const [apiKeySet, setApiKeySet] = useState(false);
  const [clearApiKey, setClearApiKey] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [newModelInput, setNewModelInput] = useState('');
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [model, setModel] = useState('');
  const [normalEffort, setNormalEffort] = useState('');
  const [reasoningEffort, setReasoningEffort] = useState('');
  const [reasoningModel, setReasoningModel] = useState('');
  const [priority,setPriority] = useState<'tavily'|'keenable'>('tavily');
  const [fallback,setFallback] = useState(true);
  const [keys,setKeys] = useState({tavily:'',keenable:''});
  const [saved,setSaved] = useState({tavily:false,keenable:false});
  const [clear,setClear] = useState({tavily:false,keenable:false});

  const [systemPrompt, setSystemPrompt] = useState('');
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(4096);
  const [contextLength, setContextLength] = useState(32);

  const [siteName, setSiteName] = useState('LuoSeek');
  const [welcome, setWelcome] = useState('今天有什么可以帮你？');
  const [logo, setLogo] = useState('');
  const [registration, setRegistration] = useState(false);

  // Users
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [action,setAction] = useState<UserAction | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});
  const [updatingUserId, setUpdatingUserId] = useState<string | number | null>(null);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3000);
  }, []);

  const applyConfig = useCallback((cfg: AdminConfig) => {
    setBaseUrl(cfg.baseUrl || '');
    setApiKey('');
    setApiKeySet(Boolean(cfg.apiKeySet));
    setClearApiKey(false);
    setModels(Array.isArray(cfg.models) ? cfg.models : []);
    setModel(cfg.model || '');
    setNormalEffort(cfg.normalEffort || '');
    setReasoningEffort(cfg.reasoningEffort || '');
    setReasoningModel(cfg.reasoningModel || '');
    setPriority(cfg.searchPriority);
    setFallback(cfg.searchFallback);
    setKeys({tavily:'',keenable:''});
    setSaved({tavily:cfg.tavilyKeySet,keenable:cfg.keenableKeySet});
    setClear({tavily:false,keenable:false});
    setSystemPrompt(cfg.systemPrompt || '');
    setTemperature(typeof cfg.temperature === 'number' ? cfg.temperature : 0.7);
    setMaxTokens(typeof cfg.maxTokens === 'number' ? cfg.maxTokens : 4096);
    setContextLength(typeof cfg.contextLength === 'number' ? cfg.contextLength : 32);
    setSiteName(cfg.siteName || 'LuoSeek');
    setWelcome(cfg.welcome || '');
    setLogo(cfg.logo || '');
    setRegistration(Boolean(cfg.registration));
  }, []);

  const loadAll = useCallback(async (usersOnly = false) => {
    setLoading(true);
    setError('');
    try {
      const [cfg, userList] = await Promise.all([usersOnly ? null : getAdminConfig(), getAdminUsers()]);
      if (cfg) applyConfig(cfg);
      setUsers(userList);
      const drafts: Record<string, string> = {};
      for (const u of userList) drafts[String(u.id)] = String(u.quota);
      setQuotaDrafts(drafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载管理后台数据失败');
    } finally {
      setLoading(false);
    }
  }, [applyConfig]);

  useEffect(() => {
    if (user.admin) {
      void loadAll();
    }
  }, [user.admin, loadAll]);

  const buildPayload = () => {
    const cleanModels = Array.from(new Set(models.map((m) => m.trim()).filter(Boolean)));
    const payload: Record<string, unknown> = {
      baseUrl: baseUrl.trim(),
      models: cleanModels,
      model: model.trim(),
      reasoningModel: reasoningModel.trim(),
      normalEffort: normalEffort.trim(),
      reasoningEffort: reasoningEffort.trim(),
      searchPriority:priority, searchFallback:fallback,
      tavilyKey:keys.tavily.trim(), keenableKey:keys.keenable.trim(),
      clearTavilyKey:clear.tavily, clearKeenableKey:clear.keenable,
      systemPrompt,
      temperature: Number(temperature),
      maxTokens: Math.max(1, Math.round(Number(maxTokens) || 4096)),
      contextLength: Math.max(1, Math.round(Number(contextLength) || 32)),
      siteName: siteName.trim() || 'LuoSeek',
      welcome: welcome.trim(),
      logo: logo.trim(),
      registration,
    };
    if (apiKey.trim()) {
      payload.apiKey = apiKey.trim();
    } else if (clearApiKey) {
      payload.clearApiKey = true;
    }
    return payload;
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const updated = await updateAdminConfig(buildPayload());
      applyConfig(updated);
      await onConfigSaved();
      flashToast('配置已保存并生效');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存配置失败');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setError('');
    try {
      const res = await testAdminConnection(buildPayload());
      const found = Array.isArray(res.models) ? res.models : [];
      setDiscoveredModels(found);
      flashToast(`连接成功，获取到 ${found.length} 个模型`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '连接测试失败');
    } finally {
      setTesting(false);
    }
  };

  const handleAddModel = () => {
    const trimmed = newModelInput.trim();
    if (!trimmed) return;
    if (!models.includes(trimmed)) {
      const next = [...models, trimmed];
      setModels(next);
    }
    setNewModelInput('');
  };

  const handleToggleDiscovered = (m: string) => {
    if (models.includes(m)) {
      setModels(models.filter((item) => item !== m));
    } else {
      const next = [...models, m];
      setModels(next);
    }
  };

  const handleImportAllDiscovered = () => {
    const merged = Array.from(new Set([...models, ...discoveredModels]));
    setModels(merged);
    flashToast(`已导入 ${discoveredModels.length} 个模型`);
  };

  const handleUpdateUser = async (
    target: AdminUser,
    patch: { disabled?: boolean; quota?: number },
  ) => {
    setUpdatingUserId(target.id);
    setError('');
    try {
      await patchAdminUser(target.id, patch);
      setUsers((prev) =>
        prev.map((item) =>
          item.id === target.id
            ? {
                ...item,
                disabled: patch.disabled ?? item.disabled,
                quota: patch.quota ?? item.quota,
              }
            : item,
        ),
      );
      flashToast(`已更新用户「${target.username}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新用户失败');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => u.username.toLowerCase().includes(q));
  }, [users, userSearch]);

  const stats = useMemo(() => {
    let totalRequests = 0;
    let totalTokens = 0;
    let activeCount = 0;
    for (const u of users) {
      totalRequests += u.requests || 0;
      totalTokens += u.tokens || 0;
      if (!u.disabled) activeCount++;
    }
    return { totalUsers: users.length, activeCount, totalRequests, totalTokens };
  }, [users]);

  if (!user.admin) {
    return (
      <div
        className="ds-theme min-h-full flex flex-col items-center justify-center p-6 text-center"
        style={{ backgroundColor: 'var(--dsw-alias-bg-base)' }}
      >
        <AlertCircle
          className="w-10 h-10 mb-3"
          style={{ color: 'var(--dsw-alias-state-error-primary)' }}
        />
        <h2
          className="text-lg font-semibold mb-1"
          style={{ color: 'var(--dsw-alias-label-primary)' }}
        >
          需要管理员权限
        </h2>
        <p className="text-sm mb-5" style={{ color: 'var(--dsw-alias-label-secondary)' }}>
          当前账号（{user.username}）不是管理员，无法访问管理后台。
        </p>
        <button
          type="button"
          onClick={onBackToChat}
          className="px-4 py-2 rounded-xl border-0 text-white text-sm font-medium cursor-pointer"
          style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
        >
          返回对话
        </button>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof Cpu }> = [
    { id: 'api', label: '接口与模型', icon: Cpu },
    { id: 'params', label: '参数与提示词', icon: Sliders },
    { id: 'brand', label: '品牌与站点', icon: Palette },
    { id: 'users', label: '用户与用量', icon: Users },
  ];

  const inputStyle = {
    backgroundColor: 'var(--dsw-alias-bg-base)',
    border: '1px solid var(--dsw-alias-border-l2)',
    color: 'var(--dsw-alias-label-primary)',
  };

  return (
    <div
      className="ds-theme min-h-full w-full flex flex-col"
      style={{ backgroundColor: 'var(--dsw-alias-bg-base)' }}
    >
      {/* Top Bar */}
      <header
        className="sticky top-0 z-20 h-[58px] px-4 md:px-6 flex items-center justify-between"
        style={{
          backgroundColor: 'var(--dsw-alias-bg-base)',
          borderBottom: '1px solid var(--dsw-alias-border-l1)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[13.5px] font-medium border-0 cursor-pointer transition-colors hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
            style={{
              backgroundColor: 'var(--dsw-alias-bg-layer-2)',
              color: 'var(--dsw-alias-label-primary)',
            }}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回对话</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <BrandLogo logo={logo} size={24} />
            <span
              className="font-semibold text-[15px] truncate"
              style={{ color: 'var(--dsw-alias-label-primary)' }}
            >
              {siteName} 管理后台
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="ls-action-icon-btn"
            style={{ width: 34, height: 34 }}
            title={theme === 'dark' ? '浅色模式' : '深色模式'}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {tab !== 'users' && (
            <button
              type="button"
              disabled={saving || loading}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl border-0 text-white text-[13.5px] font-medium cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
            >
              <Save className="w-4 h-4" />
              <span>{saving ? '保存中...' : '保存配置'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm text-white shadow-lg"
          style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
        >
          <Check className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Main Content */}
      <div className="max-w-[1040px] w-full mx-auto px-4 md:px-6 py-6 flex-1">
        {/* Tabs */}
        <div className="flex flex-wrap gap-2 mb-6">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13.5px] font-medium cursor-pointer transition-all"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--dsw-alias-button-ghost-active-fill)',
                        border: '1px solid var(--dsw-alias-button-ghost-active-border)',
                        color: 'var(--dsw-alias-brand-text)',
                      }
                    : {
                        backgroundColor: 'var(--dsw-alias-bg-layer-1)',
                        border: '1px solid var(--dsw-alias-border-l2)',
                        color: 'var(--dsw-alias-label-secondary)',
                      }
                }
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            className="mb-5 flex items-start gap-2 px-4 py-3 rounded-xl text-[13.5px]"
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.28)',
              color: 'var(--dsw-alias-state-error-primary)',
            }}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1">{error}</span>
            <button
              type="button"
              onClick={() => setError('')}
              className="border-0 bg-transparent cursor-pointer p-0 text-inherit"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div
            className="py-20 text-center text-sm"
            style={{ color: 'var(--dsw-alias-label-tertiary)' }}
          >
            正在加载后台配置...
          </div>
        ) : (
          <div className="space-y-6">
            {tab === 'api' && (
              <>
                {/* API Endpoint Card */}
                <section
                  className="rounded-2xl p-5 space-y-4"
                  style={{
                    backgroundColor: 'var(--dsw-alias-bg-layer-1)',
                    border: '1px solid var(--dsw-alias-border-l2)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2
                        className="text-[15.5px] font-semibold"
                        style={{ color: 'var(--dsw-alias-label-primary)' }}
                      >
                        OpenAI 兼容接口配置
                      </h2>
                      <p
                        className="text-xs mt-0.5"
                        style={{ color: 'var(--dsw-alias-label-secondary)' }}
                      >
                        支持 DeepSeek 官方 API、第三方中转站及本地 vLLM / Ollama（密钥仅保存于服务端）
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={testing}
                      onClick={() => void handleTest()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[13px] font-medium cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--dsw-alias-button-ghost-active-fill)',
                        border: '1px solid var(--dsw-alias-button-ghost-active-border)',
                        color: 'var(--dsw-alias-brand-text)',
                      }}
                    >
                      <FlaskConical className="w-4 h-4" />
                      <span>{testing ? '测试中...' : '测试连接并拉取模型'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label
                        className="block text-xs font-medium mb-1.5"
                        style={{ color: 'var(--dsw-alias-label-secondary)' }}
                      >
                        API Base URL
                      </label>
                      <input
                        type="url"
                        value={baseUrl}
                        onChange={(e) => setBaseUrl(e.target.value)}
                        placeholder="https://api.deepseek.com/v1"
                        className="w-full h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          className="text-xs font-medium"
                          style={{ color: 'var(--dsw-alias-label-secondary)' }}
                        >
                          API Key
                        </label>
                        {apiKeySet && !clearApiKey && (
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              已配置密钥
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setClearApiKey(true);
                                setApiKey('');
                              }}
                              className="border-0 bg-transparent cursor-pointer text-rose-500 hover:underline p-0"
                            >
                              清除
                            </button>
                          </div>
                        )}
                        {clearApiKey && (
                          <span className="text-[11px] text-amber-500">保存后将清空密钥</span>
                        )}
                      </div>
                      <input
                        type="password"
                        value={apiKey}
                        onChange={(e) => {
                          setApiKey(e.target.value);
                          if (e.target.value) setClearApiKey(false);
                        }}
                        placeholder={apiKeySet ? '留空保持当前 API Key 不变' : 'sk-...'}
                        className="w-full h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  {/* Discovered Models from Test */}
                  {discoveredModels.length > 0 && (
                    <div
                      className="rounded-xl p-3.5 space-y-2.5"
                      style={{
                        backgroundColor: 'var(--dsw-alias-bg-layer-2)',
                        border: '1px solid var(--dsw-alias-border-l1)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className="text-xs font-medium"
                          style={{ color: 'var(--dsw-alias-label-secondary)' }}
                        >
                          接口返回的模型（点击添加/移除）
                        </span>
                        <button
                          type="button"
                          onClick={handleImportAllDiscovered}
                          className="text-xs font-medium border-0 bg-transparent cursor-pointer"
                          style={{ color: 'var(--dsw-alias-brand-text)' }}
                        >
                          全部导入
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-[160px] overflow-y-auto">
                        {discoveredModels.map((m) => {
                          const selected = models.includes(m);
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() => handleToggleDiscovered(m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs cursor-pointer transition-colors"
                              style={
                                selected
                                  ? {
                                      backgroundColor: 'var(--dsw-alias-button-ghost-active-fill)',
                                      border: '1px solid var(--dsw-alias-button-ghost-active-border)',
                                      color: 'var(--dsw-alias-brand-text)',
                                    }
                                  : {
                                      backgroundColor: 'var(--dsw-alias-bg-base)',
                                      border: '1px solid var(--dsw-alias-border-l2)',
                                      color: 'var(--dsw-alias-label-secondary)',
                                    }
                              }
                            >
                              {selected ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                              <span>{m}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>

                {/* Models & Role Mapping Card */}
                <section
                  className="rounded-2xl p-4 space-y-4"
                  style={{
                    backgroundColor: 'var(--dsw-alias-bg-layer-1)',
                    border: '1px solid var(--dsw-alias-border-l2)',
                  }}
                >
                  <div>
                    <h2
                      className="text-[15.5px] font-semibold"
                      style={{ color: 'var(--dsw-alias-label-primary)' }}
                    >
                      展示名称与对话模型
                    </h2>
                    <p
                      className="text-xs mt-0.5"
                      style={{ color: 'var(--dsw-alias-label-secondary)' }}
                    >
                      下拉菜单中的名称仅供展示。实际请求只由下方两个模型和深度思考开关决定。
                    </p>
                  </div>

                  {/* Add Custom Model */}
                  <div className="space-y-2.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newModelInput}
                        onChange={(e) => setNewModelInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddModel();
                          }
                        }}
                        placeholder="添加自定义展示名称"
                        className="flex-1 h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                        style={inputStyle}
                      />
                      <button
                        type="button"
                        onClick={handleAddModel}
                        className="inline-flex items-center gap-1 px-4 rounded-xl border-0 text-white text-sm font-medium cursor-pointer"
                        style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
                      >
                        <Plus className="w-4 h-4" />
                        <span>添加</span>
                      </button>
                    </div>

                    {models.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {models.map((m) => (
                          <div
                            key={m}
                            className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-xl text-xs font-medium"
                            style={{
                              backgroundColor: 'var(--dsw-alias-bg-layer-2)',
                              border: '1px solid var(--dsw-alias-border-l2)',
                              color: 'var(--dsw-alias-label-primary)',
                            }}
                          >
                            <span>{m}</span>
                            <button
                              type="button"
                              onClick={() => setModels(models.filter((item) => item !== m))}
                              className="ls-action-icon-btn hover:!text-rose-500"
                              style={{ width: 20, height: 20 }}
                              title="删除展示名称"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div
                        className="text-xs py-2"
                        style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                      >
                        暂无展示名称，对话页将隐藏下拉菜单。
                      </div>
                    )}
                  </div>

                  {/* Role Mapping */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div>
                      <label
                        className="block text-xs font-medium mb-1.5"
                        style={{ color: 'var(--dsw-alias-label-secondary)' }}
                      >
                        普通对话模型
                      </label>
                      <input
                        list="luoseek-models-list"
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                        placeholder="如 deepseek-chat"
                        className="w-full h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                        style={inputStyle}
                      />
                      <label htmlFor="normal-effort" className="block text-xs font-medium mt-3 mb-1.5">
                        普通对话 · 思考深度
                      </label>
                      <input
                        id="normal-effort"
                        list="effort-options"
                        value={normalEffort}
                        onChange={(e) => setNormalEffort(e.target.value)}
                        placeholder="例如 low，留空使用接口默认值"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="w-full h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>

                    <div>
                      <label
                        className="block text-xs font-medium mb-1.5"
                        style={{ color: 'var(--dsw-alias-label-secondary)' }}
                      >
                        深度思考模型
                      </label>
                      <input
                        list="luoseek-models-list"
                        value={reasoningModel}
                        onChange={(e) => setReasoningModel(e.target.value)}
                        placeholder="如 deepseek-reasoner"
                        className="w-full h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                        style={inputStyle}
                      />
                      <label htmlFor="reasoning-effort" className="block text-xs font-medium mt-3 mb-1.5">
                        深度思考 · 思考深度
                      </label>
                      <input
                        id="reasoning-effort"
                        list="effort-options"
                        value={reasoningEffort}
                        onChange={(e) => setReasoningEffort(e.target.value)}
                        placeholder="例如 high，留空使用接口默认值"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="w-full h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                        style={inputStyle}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <datalist id="effort-options">
                        {['none', 'low', 'medium', 'high', 'max'].map(value => <option key={value} value={value} />)}
                      </datalist>
                      <p className="mt-1.5 text-xs" style={{color:'var(--dsw-alias-label-secondary)'}}>
                        两个模型分别设置 reasoning_effort。未填写的一侧不会发送该参数。
                      </p>
                    </div>
                    <datalist id="luoseek-models-list">
                      {discoveredModels.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </div>
                </section>
                <section className="rounded-2xl p-4 space-y-3" style={{backgroundColor:'var(--dsw-alias-bg-layer-1)', border:'1px solid var(--dsw-alias-border-l2)'}}>
                  <h2 className="text-[15px] font-semibold">联网搜索</h2>
                  <p className="text-xs leading-5">开启搜索后，本轮问题将发送至搜索服务。只填一个密钥时仅使用该服务。留空保留已保存的密钥。</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(['tavily','keenable'] as const).map(id => (
                      <div key={id}>
                        <label className="block text-xs font-medium">
                          {id==='tavily'?'Tavily':'Keenable'} API Key
                          <input type="password" autoComplete="new-password" disabled={clear[id]} value={keys[id]}
                            onChange={e=>setKeys({...keys,[id]:e.target.value})}
                            placeholder={saved[id]?'已保存，输入新密钥可替换':'未配置'}
                            className="mt-1 w-full h-9 px-3 rounded-lg text-sm" style={inputStyle}/>
                        </label>
                        {saved[id] && <label className="mt-2 flex items-center gap-2 text-xs">
                          <input type="checkbox" checked={clear[id]} onChange={e=>setClear({...clear,[id]:e.target.checked})}/>
                          保存时清除此密钥
                        </label>}
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 flex-wrap text-xs">
                    <label>优先使用
                      <select className="ml-2 h-9 px-2 rounded-lg" style={inputStyle} value={priority}
                        onChange={e=>setPriority(e.target.value==='keenable'?'keenable':'tavily')}>
                        <option value="tavily">Tavily</option>
                        <option value="keenable">Keenable</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={fallback} onChange={e=>setFallback(e.target.checked)}/>
                      失败、超时或无结果时自动尝试另一家
                    </label>
                  </div>
                </section>
              </>
            )}

            {tab === 'params' && (
              <section
                className="rounded-2xl p-4 space-y-4"
                style={{
                  backgroundColor: 'var(--dsw-alias-bg-layer-1)',
                  border: '1px solid var(--dsw-alias-border-l2)',
                }}
              >
                <div>
                  <h2
                    className="text-[15.5px] font-semibold"
                    style={{ color: 'var(--dsw-alias-label-primary)' }}
                  >
                    生成参数与系统提示词
                  </h2>
                  <p
                    className="text-xs mt-0.5"
                    style={{ color: 'var(--dsw-alias-label-secondary)' }}
                  >
                    所有参数实时保存在服务端 SQLite，无需重新构建
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        className="text-xs font-medium"
                        style={{ color: 'var(--dsw-alias-label-secondary)' }}
                      >
                        Temperature (0 ~ 2)
                      </label>
                      <span
                        className="text-xs font-mono font-semibold"
                        style={{ color: 'var(--dsw-alias-brand-text)' }}
                      >
                        {temperature.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={temperature}
                      onChange={(e) => setTemperature(parseFloat(e.target.value))}
                      className="w-full accent-[#3964FE]"
                    />
                  </div>

                  <div>
                    <label
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--dsw-alias-label-secondary)' }}
                    >
                      最大输出 Token（maxTokens）
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={128000}
                      value={maxTokens}
                      onChange={(e) => setMaxTokens(Number(e.target.value))}
                      className="w-full h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--dsw-alias-label-secondary)' }}
                    >
                      上下文消息条数（contextLength）
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={contextLength}
                      onChange={(e) => setContextLength(Number(e.target.value))}
                      className="w-full h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                      style={inputStyle}
                    />
                  </div>
                </div>

                <div>
                  <label
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: 'var(--dsw-alias-label-secondary)' }}
                  >
                    全局系统提示词（System Prompt）
                  </label>
                  <textarea
                    rows={6}
                    value={systemPrompt}
                    onChange={(e) => setSystemPrompt(e.target.value)}
                    placeholder="可选：为所有对话注入统一的系统人设或输出规范..."
                    className="w-full p-3 rounded-xl text-sm leading-relaxed focus:outline-none resize-y"
                    style={inputStyle}
                  />
                </div>
              </section>
            )}

            {tab === 'brand' && (
              <section
                className="rounded-2xl p-4 space-y-4"
                style={{
                  backgroundColor: 'var(--dsw-alias-bg-layer-1)',
                  border: '1px solid var(--dsw-alias-border-l2)',
                }}
              >
                <div>
                  <h2
                    className="text-[15.5px] font-semibold"
                    style={{ color: 'var(--dsw-alias-label-primary)' }}
                  >
                    品牌与站点访问设置
                  </h2>
                  <p
                    className="text-xs mt-0.5"
                    style={{ color: 'var(--dsw-alias-label-secondary)' }}
                  >
                    自定义站点名称、Logo、欢迎语及公开注册开关
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--dsw-alias-label-secondary)' }}
                    >
                      网站名称（siteName）
                    </label>
                    <input
                      type="text"
                      value={siteName}
                      onChange={(e) => setSiteName(e.target.value)}
                      placeholder="LuoSeek"
                      className="w-full h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label
                      className="block text-xs font-medium mb-1.5"
                      style={{ color: 'var(--dsw-alias-label-secondary)' }}
                    >
                      欢迎语（welcome）
                    </label>
                    <input
                      type="text"
                      value={welcome}
                      onChange={(e) => setWelcome(e.target.value)}
                      placeholder="今天有什么可以帮你？"
                      className="w-full h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                      style={inputStyle}
                    />
                  </div>
                </div>

                <div>
                  <label
                    className="block text-xs font-medium mb-1.5"
                    style={{ color: 'var(--dsw-alias-label-secondary)' }}
                  >
                    自定义 Logo（图片 URL / data:image / 1~4 字符缩写，留空使用内置图标）
                  </label>
                  <div className="flex items-center gap-3">
                    <BrandLogo logo={logo} size={42} />
                    <input
                      type="text"
                      value={logo}
                      onChange={(e) => setLogo(e.target.value)}
                      placeholder="https://example.com/logo.png 或留空"
                      className="flex-1 h-[36px] px-3 rounded-xl text-sm focus:outline-none"
                      style={inputStyle}
                    />
                  </div>
                </div>

                <div
                  className="flex items-center justify-between p-4 rounded-xl"
                  style={{
                    backgroundColor: 'var(--dsw-alias-bg-layer-2)',
                    border: '1px solid var(--dsw-alias-border-l1)',
                  }}
                >
                  <div>
                    <div
                      className="text-sm font-medium"
                      style={{ color: 'var(--dsw-alias-label-primary)' }}
                    >
                      允许新用户自主注册
                    </div>
                    <div
                      className="text-xs mt-0.5"
                      style={{ color: 'var(--dsw-alias-label-secondary)' }}
                    >
                      关闭后登录页将隐藏注册入口，仅已存在账号可登录
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={registration}
                    onClick={() => setRegistration((prev) => !prev)}
                    className="relative inline-flex h-6 w-11 items-center rounded-full border-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: registration
                        ? 'var(--dsw-alias-brand-primary)'
                        : 'var(--dsw-alias-border-l2)',
                    }}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        registration ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </section>
            )}

            {tab === 'users' && (
              <>
                {/* Usage Overview Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                  {[
                    { label: '总用户数', value: String(stats.totalUsers) },
                    { label: '启用用户', value: String(stats.activeCount) },
                    { label: '累计请求数', value: formatNumber(stats.totalRequests) },
                    { label: '累计 Token 消耗', value: formatNumber(stats.totalTokens) },
                  ].map((card) => (
                    <div
                      key={card.label}
                      className="rounded-2xl p-4"
                      style={{
                        backgroundColor: 'var(--dsw-alias-bg-layer-1)',
                        border: '1px solid var(--dsw-alias-border-l2)',
                      }}
                    >
                      <div
                        className="text-xs"
                        style={{ color: 'var(--dsw-alias-label-secondary)' }}
                      >
                        {card.label}
                      </div>
                      <div
                        className="text-2xl font-bold mt-1.5"
                        style={{ color: 'var(--dsw-alias-label-primary)' }}
                      >
                        {card.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* User Management Table */}
                <section
                  className="rounded-2xl p-5 space-y-4"
                  style={{
                    backgroundColor: 'var(--dsw-alias-bg-layer-1)',
                    border: '1px solid var(--dsw-alias-border-l2)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2
                      className="text-[15.5px] font-semibold"
                      style={{ color: 'var(--dsw-alias-label-primary)' }}
                    >
                      用户列表与额度控制
                    </h2>
                    <button type="button" onClick={()=>setAction({kind:'create'})}
                      className="inline-flex items-center gap-1 px-3 py-2 text-sm text-white rounded-xl bg-blue-600">
                      <Plus size={15}/>创建用户
                    </button>
                    {action && <UserDialog action={action} close={()=>setAction(null)} saved={(created)=>{
                      setAction(null);
                      if(created) {
                        setUserSearch('');
                        setUsers(prev=>[...prev,created]);
                        flashToast('用户已创建');
                      } else if(action.kind==='delete') {
                        setUsers(prev=>prev.filter(u=>u.id!==action.target.id));
                        flashToast('用户及其聊天记录已删除');
                      } else flashToast('密码已修改，原有登录已失效');
                    }}/>}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="搜索用户名..."
                        className="h-[34px] px-3 rounded-xl text-xs focus:outline-none"
                        style={inputStyle}
                      />
                      <button
                        type="button"
                        onClick={() => void loadAll(true)}
                        className="ls-action-icon-btn"
                        style={{ width: 34, height: 34 }}
                        title="刷新列表"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr
                          style={{
                            borderBottom: '1px solid var(--dsw-alias-border-l2)',
                            color: 'var(--dsw-alias-label-secondary)',
                          }}
                        >
                          <th className="py-2.5 px-3 font-medium text-xs">用户</th>
                          <th className="py-2.5 px-3 font-medium text-xs">角色</th>
                          <th className="py-2.5 px-3 font-medium text-xs">请求次数</th>
                          <th className="py-2.5 px-3 font-medium text-xs">Token 消耗</th>
                          <th className="py-2.5 px-3 font-medium text-xs">请求额度（0=无限）</th>
                          <th className="py-2.5 px-3 font-medium text-xs text-right">状态操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUsers.map((u) => {
                          const key = String(u.id);
                          const draftVal = quotaDrafts[key] ?? String(u.quota);
                          const busy = updatingUserId === u.id;
                          return (
                            <tr
                              key={key}
                              style={{ borderBottom: '1px solid var(--dsw-alias-border-l1)' }}
                            >
                              <td
                                className="py-3 px-3 font-medium"
                                style={{ color: 'var(--dsw-alias-label-primary)' }}
                              >
                                <div className="max-w-[180px] truncate" title={u.username}>{u.username}</div>
                                <div className="flex gap-3 whitespace-nowrap text-xs mt-1">
                                  {(!u.admin || u.id === user.id) && <button type="button" disabled={busy} className="py-1 text-blue-500"
                                    onClick={()=>setAction({kind:'password',target:u})}>修改密码</button>}
                                  {!u.admin && <button type="button" disabled={busy} className="py-1 text-red-500"
                                    onClick={()=>setAction({kind:'delete',target:u})}>删除用户</button>}
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <span
                                  className="inline-block px-2 py-0.5 rounded-md text-xs font-medium"
                                  style={
                                    u.admin
                                      ? {
                                          backgroundColor:
                                            'var(--dsw-alias-button-ghost-active-fill)',
                                          color: 'var(--dsw-alias-brand-text)',
                                        }
                                      : {
                                          backgroundColor: 'var(--dsw-alias-bg-layer-2)',
                                          color: 'var(--dsw-alias-label-secondary)',
                                        }
                                  }
                                >
                                  {u.admin ? '管理员' : '普通用户'}
                                </span>
                              </td>
                              <td
                                className="py-3 px-3 font-mono text-xs"
                                style={{ color: 'var(--dsw-alias-label-primary)' }}
                              >
                                {u.requests}
                              </td>
                              <td
                                className="py-3 px-3 font-mono text-xs"
                                style={{ color: 'var(--dsw-alias-label-primary)' }}
                              >
                                {formatNumber(u.tokens)}
                              </td>
                              <td className="py-3 px-3">
                                {u.admin ? (
                                  <span
                                    className="text-xs"
                                    style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                                  >
                                    无限制
                                  </span>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="number"
                                      min={0}
                                      value={draftVal}
                                      onChange={(e) =>
                                        setQuotaDrafts((prev) => ({
                                          ...prev,
                                          [key]: e.target.value,
                                        }))
                                      }
                                      className="w-24 h-[30px] px-2 rounded-lg text-xs font-mono focus:outline-none"
                                      style={inputStyle}
                                    />
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        const parsed = Math.max(0, Math.floor(Number(draftVal) || 0));
                                        void handleUpdateUser(u, { quota: parsed });
                                      }}
                                      className="px-2.5 h-[30px] rounded-lg border-0 text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                                      style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
                                    >
                                      应用
                                    </button>
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right">
                                {u.admin ? (
                                  <span
                                    className="text-xs"
                                    style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                                  >
                                    —
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleUpdateUser(u, { disabled: !u.disabled })
                                    }
                                    className="px-3 py-1 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
                                    style={
                                      u.disabled
                                        ? {
                                            backgroundColor: 'rgba(16, 185, 129, 0.12)',
                                            border: '1px solid rgba(16, 185, 129, 0.35)',
                                            color: '#10b981',
                                          }
                                        : {
                                            backgroundColor: 'rgba(239, 68, 68, 0.1)',
                                            border: '1px solid rgba(239, 68, 68, 0.3)',
                                            color: 'var(--dsw-alias-state-error-primary)',
                                          }
                                    }
                                  >
                                    {u.disabled ? '已禁用（点击启用）' : '正常（点击禁用）'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
