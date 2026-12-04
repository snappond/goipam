import React, { useState } from 'react';
import { setupAuth } from '../api/client';
import { AuthStatus } from '../types';
import { Shield, Lock, Unlock, ArrowRight, Network } from 'lucide-react';

interface InitialSetupModalProps {
  isOpen: boolean;
  onCompleted: (status: AuthStatus) => void;
}

export const InitialSetupModal: React.FC<InitialSetupModalProps> = ({
  isOpen,
  onCompleted,
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleEnableAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 4) {
      setError('パスワードは4文字以上で入力してください');
      return;
    }
    if (password !== confirmPassword) {
      setError('確認用パスワードが一致しません');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await setupAuth({ enable: true, password });
      onCompleted({
        auth_initialized: res.auth_initialized,
        auth_enabled: res.auth_enabled,
        is_edit_mode: res.is_edit_mode,
      });
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined;
      setError(msg || '設定の保存に失敗しました');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await setupAuth({ enable: false });
      onCompleted({
        auth_initialized: res.auth_initialized,
        auth_enabled: res.auth_enabled,
        is_edit_mode: res.is_edit_mode,
      });
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined;
      setError(msg || '初期設定のスキップに失敗しました');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="initial-setup-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl border border-slate-200 overflow-hidden">
        {/* ヘッダー */}
        <div className="px-6 py-5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-white/20 rounded-xl">
              <Network className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 id="initial-setup-title" className="text-lg font-bold">
                GoIPAM 初期セットアップ
              </h2>
              <p className="text-xs text-blue-100 mt-0.5">
                運用スタイルに合わせて、編集保護（読み取りモード）の有効/無効を選択してください
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}

          {/* パスワードを設定する（オプション） */}
          <form
            onSubmit={handleEnableAuth}
            className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-4"
          >
            <div className="flex items-start space-x-3">
              <div className="p-2 bg-blue-100 text-blue-700 rounded-lg mt-0.5">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  編集パスワードを設定する（チーム・共有運用向け）
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  通常アクセス時は「読み取り専用モード」で開きます。編集・削除・スキャン時のみパスワードが必要になり、読み取りユーザーからは「IP登録依頼」を送れるようになります。
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="setup-password"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  編集用パスワード（4文字以上）
                </label>
                <input
                  id="setup-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="パスワードを入力"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label
                  htmlFor="setup-password-confirm"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  パスワード（確認）
                </label>
                <input
                  id="setup-password-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="もう一度入力"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors disabled:opacity-50"
              >
                <Shield className="w-4 h-4" />
                <span>{isSubmitting ? '設定中...' : 'パスワードを設定して始める'}</span>
              </button>
            </div>
          </form>

          {/* スキップして認証なしで使う */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start space-x-3">
              <div className="p-2 bg-slate-200 text-slate-700 rounded-lg mt-0.5">
                <Unlock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  認証なしで使う（常に編集モード）
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  個人利用や完全に閉じたネットワーク向け。後からヘッダーの設定ボタンでいつでもパスワードを追加できます。
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSkip}
              disabled={isSubmitting}
              className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 text-sm font-medium rounded-lg border border-slate-300 shadow-sm transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <span>スキップして開始</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
