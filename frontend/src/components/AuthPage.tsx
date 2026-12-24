import { useState, type FormEvent } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, Moon, Sun, User } from 'lucide-react';
import type { SessionData, SiteSettings, ThemeMode } from '../types';
import { login, register, setupAdmin } from '../lib/api';
import { BrandLogo } from './BrandLogo';

interface AuthPageProps {
  setupRequired: boolean;
  settings: SiteSettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (session: SessionData, jumpToAdmin?: boolean) => void;
}

/**
 * Reuses upstream DeepSeek auth card styling (.ds-auth-form-wrapper) and --dsw-* tokens
 * for initial admin setup (/api/setup), login (/api/login), and optional registration (/api/register).
 */
export function AuthPage({
  setupRequired,
  settings,
  theme,
  onToggleTheme,
  onAuthenticated,
}: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const siteName = settings.siteName || 'LuoSeek';
  const [installName, setInstallName] = useState(siteName);
  const canRegister = !setupRequired && settings.registration;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanUser = username.trim();
    if (!cleanUser) {
      setError('请输入用户名');
      return;
    }
    if (password.length < 8) {
      setError('密码长度不能少于 8 位');
      return;
    }
    if ((setupRequired || mode === 'register') && password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }
    if (setupRequired && !setupToken.trim()) {
      setError('请输入服务端日志中的初始化码');
      return;
    }

    setSubmitting(true);
    try {
      let nextSession: SessionData;
      if (setupRequired) {
        nextSession = await setupAdmin({
          username: cleanUser,
          password,
          setupToken: setupToken.trim(),
          siteName: installName.trim(),
        });
        onAuthenticated(nextSession, true);
      } else if (mode === 'register' && canRegister) {
        nextSession = await register({ username: cleanUser, password });
        onAuthenticated(nextSession, false);
      } else {
        nextSession = await login({ username: cleanUser, password });
        onAuthenticated(nextSession, false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="ds-theme min-h-full w-full flex flex-col items-center justify-center px-4 py-10 relative"
      style={{ backgroundColor: 'var(--dsw-alias-bg-base)' }}
    >
      <button
        type="button"
        onClick={onToggleTheme}
        className="ls-action-icon-btn fixed top-4 right-4"
        style={{ width: 36, height: 36 }}
        title={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
      >
        {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
      </button>

      <div
        className="ds-auth-form-wrapper w-full max-w-[400px] rounded-2xl p-7"
        style={{
          backgroundColor: 'var(--dsw-alias-bg-layer-1)',
          border: '1px solid var(--dsw-alias-border-l2)',
          boxShadow: 'var(--dsw-shadow-lv2)',
        }}
      >
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo logo={settings.logo} size={46} />
          <h1
            className="text-[22px] font-bold mt-3 tracking-tight"
            style={{ color: 'var(--dsw-alias-label-primary)' }}
          >
            {setupRequired ? `初始化 ${siteName}` : siteName}
          </h1>
          <p className="text-[13px] mt-1" style={{ color: 'var(--dsw-alias-label-secondary)' }}>
            {setupRequired
              ? '创建管理员后将关闭安装入口，并进入后台配置模型。'
              : mode === 'register'
                ? '注册新账号开始使用'
                : '登录账号以同步你的对话历史'}
          </p>
        </div>

        {/* Login / Register Switch */}
        {canRegister && (
          <div
            className="grid grid-cols-2 p-1 rounded-xl mb-5"
            style={{ backgroundColor: 'var(--dsw-alias-bg-layer-2)' }}
          >
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className="py-1.5 rounded-lg text-[13.5px] font-medium border-0 cursor-pointer transition-all"
              style={
                mode === 'login'
                  ? {
                      backgroundColor: 'var(--dsw-alias-bg-base)',
                      color: 'var(--dsw-alias-label-primary)',
                      boxShadow: 'var(--dsw-shadow-lv1)',
                    }
                  : {
                      backgroundColor: 'transparent',
                      color: 'var(--dsw-alias-label-secondary)',
                    }
              }
            >
              登录
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className="py-1.5 rounded-lg text-[13.5px] font-medium border-0 cursor-pointer transition-all"
              style={
                mode === 'register'
                  ? {
                      backgroundColor: 'var(--dsw-alias-bg-base)',
                      color: 'var(--dsw-alias-label-primary)',
                      boxShadow: 'var(--dsw-shadow-lv1)',
                    }
                  : {
                      backgroundColor: 'transparent',
                      color: 'var(--dsw-alias-label-secondary)',
                    }
              }
            >
              注册
            </button>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {setupRequired && (
            <label className="block text-sm">
              站点名称
              <input required maxLength={64} value={installName}
                onChange={(e) => setInstallName(e.target.value)}
                className="block mt-2 w-full rounded-xl border px-3 py-3 bg-transparent"
                style={{borderColor: 'var(--dsw-alias-border-l2)'}} />
            </label>
          )}
          {setupRequired && (
            <div>
              <label
                className="block text-xs font-medium mb-1.5"
                style={{ color: 'var(--dsw-alias-label-secondary)' }}
              >
                初始化码（查看服务端启动日志）
              </label>
              <div className="relative flex items-center">
                <KeyRound
                  className="w-4 h-4 absolute left-3 pointer-events-none"
                  style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                />
                <input
                  type="text"
                  required
                  value={setupToken}
                  onChange={(e) => setSetupToken(e.target.value)}
                  placeholder="粘贴 Setup token"
                  className="w-full h-[42px] pl-9 pr-3 rounded-xl text-[14px] focus:outline-none"
                  style={{
                    backgroundColor: 'var(--dsw-alias-bg-base)',
                    border: '1px solid var(--dsw-alias-border-l2)',
                    color: 'var(--dsw-alias-label-primary)',
                  }}
                />
              </div>
            </div>
          )}

          <div>
            <label
              className="block text-xs font-medium mb-1.5"
              style={{ color: 'var(--dsw-alias-label-secondary)' }}
            >
              {setupRequired ? '管理员用户名' : '用户名'}
            </label>
            <div className="relative flex items-center">
              <User
                className="w-4 h-4 absolute left-3 pointer-events-none"
                style={{ color: 'var(--dsw-alias-label-tertiary)' }}
              />
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入用户名"
                className="w-full h-[42px] pl-9 pr-3 rounded-xl text-[14px] focus:outline-none"
                style={{
                  backgroundColor: 'var(--dsw-alias-bg-base)',
                  border: '1px solid var(--dsw-alias-border-l2)',
                  color: 'var(--dsw-alias-label-primary)',
                }}
              />
            </div>
          </div>

          <div>
            <label
              className="block text-xs font-medium mb-1.5"
              style={{ color: 'var(--dsw-alias-label-secondary)' }}
            >
              密码（至少 8 位）
            </label>
            <div className="relative flex items-center">
              <Lock
                className="w-4 h-4 absolute left-3 pointer-events-none"
                style={{ color: 'var(--dsw-alias-label-tertiary)' }}
              />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete={setupRequired || mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                className="w-full h-[42px] pl-9 pr-10 rounded-xl text-[14px] focus:outline-none"
                style={{
                  backgroundColor: 'var(--dsw-alias-bg-base)',
                  border: '1px solid var(--dsw-alias-border-l2)',
                  color: 'var(--dsw-alias-label-primary)',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 ls-action-icon-btn"
                title={showPassword ? '隐藏密码' : '显示密码'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {(setupRequired || mode === 'register') && (
            <div>
              <label
                className="block text-xs font-medium mb-1.5"
                style={{ color: 'var(--dsw-alias-label-secondary)' }}
              >
                确认密码
              </label>
              <div className="relative flex items-center">
                <Lock
                  className="w-4 h-4 absolute left-3 pointer-events-none"
                  style={{ color: 'var(--dsw-alias-label-tertiary)' }}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="请再次输入密码"
                  className="w-full h-[42px] pl-9 pr-3 rounded-xl text-[14px] focus:outline-none"
                  style={{
                    backgroundColor: 'var(--dsw-alias-bg-base)',
                    border: '1px solid var(--dsw-alias-border-l2)',
                    color: 'var(--dsw-alias-label-primary)',
                  }}
                />
              </div>
            </div>
          )}

          {error && (
            <div
              className="flex items-start gap-2 px-3 py-2.5 rounded-xl text-xs"
              style={{
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                color: 'var(--dsw-alias-state-error-primary)',
              }}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-[42px] rounded-xl border-0 text-white text-[14.5px] font-medium cursor-pointer transition-opacity disabled:opacity-60"
            style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
          >
            {submitting
              ? '提交中...'
              : setupRequired
                ? '完成初始化并进入后台'
                : mode === 'register'
                  ? '注册账号'
                  : '登录'}
          </button>
        </form>
      </div>
    </div>
  );
}
