import React, { useState, useEffect } from 'react';
import { AuthStatus } from '../types';
import { updateEditPassword, disableAuth } from '../api/client';
import { X, Shield, Lock, Unlock } from 'lucide-react';

interface SecuritySettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  authStatus: AuthStatus;
  onUpdated: (next: AuthStatus) => void;
}

export const SecuritySettingsModal: React.FC<SecuritySettingsModalProps> = ({
  isOpen,
  onClose,
  authStatus,
  onUpdated,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [disableCurrentPassword, setDisableCurrentPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setDisableCurrentPassword('');
      setError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 4) {
      setError('新しいパスワードは4文字以上で入力してください');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('確認用パスワードが一致しません');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await updateEditPassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      onUpdated({
        auth_initialized: res.auth_initialized,
        auth_enabled: res.auth_enabled,
        is_edit_mode: res.is_edit_mode,
      });
      onClose();
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined;
      setError(msg || 'パスワード設定に失敗しました');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDisableAuth = async () => {
    if (!disableCurrentPassword) {
      setError('認証を解除するには現在のパスワードを入力してください');
      return;
    }
    if (!confirm('パスワード認証を無効化し、誰でも常に編集できるモードに切り替えますか？')) {
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await disableAuth(disableCurrentPassword);
      onUpdated(res);
      onClose();
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined;
      setError(msg || '認証解除に失敗しました');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-settings-title"
    >
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center space-x-2">
            <Shield className="w-4 h-4 text-blue-600" />
            <h2 id="security-settings-title" className="text-base font-semibold text-slate-900">
              編集保護・読み取りモード設定
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
            aria-label="閉じる"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* 現在のステータス */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <span className="text-slate-600 font-medium">現在の保護状態</span>
            {authStatus.auth_enabled ? (
              <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                <Lock className="w-3 h-3" />
                <span>有効（読み取りモード＋パスワード編集）</span>
              </span>
            ) : (
              <span className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 font-semibold">
                <Unlock className="w-3 h-3" />
                <span>無効（認証なし・常時編集モード）</span>
              </span>
            )}
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}

          {/* パスワード設定・変更フォーム */}
          <form onSubmit={handleSavePassword} className="space-y-3">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              {authStatus.auth_enabled ? 'パスワード変更' : 'パスワードを設定して読み取りモードを有効化'}
            </h3>

            {authStatus.auth_enabled && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  現在のパスワード
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="現在のパスワード"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  新しいパスワード（4文字以上）
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="新しいパスワード"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  パスワード（確認）
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="もう一度入力"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition-colors disabled:opacity-50"
              >
                {authStatus.auth_enabled ? 'パスワードを変更' : 'パスワードを有効化'}
              </button>
            </div>
          </form>

          {/* 認証解除セクション */}
          {authStatus.auth_enabled && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <h3 className="text-xs font-bold text-rose-700 uppercase tracking-wider">
                認証を無効化する（常時編集モードへ戻す）
              </h3>
              <p className="text-xs text-slate-500">
                解除するとパスワードなしで誰でも編集できるようになります。
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={disableCurrentPassword}
                  onChange={(e) => setDisableCurrentPassword(e.target.value)}
                  placeholder="確認のため現在のパスワードを入力"
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                <button
                  type="button"
                  onClick={handleDisableAuth}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-sm font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  認証を解除
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
