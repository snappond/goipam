import React from 'react';
import { AuthStatus } from '../types';
import {
  Network,
  Plus,
  RefreshCw,
  Lock,
  Unlock,
  Shield,
  ClipboardList,
} from 'lucide-react';

interface NavbarProps {
  onOpenCreateSubnet: () => void;
  onRefresh: () => void;
  isLoading: boolean;
  selectedSubnetName?: string;
  onBackToHome?: () => void;
  authStatus: AuthStatus;
  pendingRequestCount: number;
  onOpenUnlock: () => void;
  onLockEditMode: () => void;
  onOpenSecuritySettings: () => void;
  onOpenRequests: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenCreateSubnet,
  onRefresh,
  isLoading,
  selectedSubnetName,
  onBackToHome,
  authStatus,
  pendingRequestCount,
  onOpenUnlock,
  onLockEditMode,
  onOpenSecuritySettings,
  onOpenRequests,
}) => {
  const { auth_enabled, is_edit_mode } = authStatus;
  const showRequestsButton = auth_enabled || pendingRequestCount > 0;

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center space-x-3 cursor-pointer" onClick={onBackToHome}>
          <div className="bg-blue-600 text-white p-2 rounded-lg shadow-sm">
            <Network className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xl font-bold tracking-tight text-slate-900">GoIPAM</span>
              <span className="text-xs bg-blue-100 text-blue-700 font-semibold px-2 py-0.5 rounded-full">v1.0</span>
            </div>
            <p className="text-xs text-slate-500 hidden sm:block">軽量IPv4アドレス管理システム</p>
          </div>
        </div>

        {selectedSubnetName && (
          <div className="hidden lg:flex items-center space-x-2 text-sm text-slate-600">
            <button
              onClick={onBackToHome}
              className="hover:text-blue-600 hover:underline"
            >
              サブネット一覧
            </button>
            <span>/</span>
            <span className="font-semibold text-slate-900">{selectedSubnetName}</span>
          </div>
        )}

        <div className="flex items-center space-x-2 sm:space-x-2.5">
          {/* 認証有効時のモード切替バッジ */}
          {auth_enabled && (
            is_edit_mode ? (
              <button
                onClick={onLockEditMode}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-semibold transition-colors"
                title="クリックして読み取りモードへ戻る（ロック）"
              >
                <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                <span>編集モード</span>
              </button>
            ) : (
              <button
                onClick={onOpenUnlock}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold transition-colors"
                title="パスワードを入力して編集モードに入る"
              >
                <Lock className="w-3.5 h-3.5 text-amber-600" />
                <span>読み取りモード</span>
              </button>
            )
          )}

          {/* 登録依頼一覧ボタン（読み取りモード有効時、または残存依頼あり時） */}
          {showRequestsButton && (
            <button
              onClick={onOpenRequests}
              className="relative inline-flex items-center space-x-1.5 px-3 py-2 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 text-xs font-medium"
              title="IP登録依頼一覧"
            >
              <ClipboardList className="w-4 h-4 text-blue-600" />
              <span className="hidden sm:inline">登録依頼</span>
              {pendingRequestCount > 0 && (
                <span className="bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none">
                  {pendingRequestCount}
                </span>
              )}
            </button>
          )}

          {/* セキュリティ設定（編集モード中のみ表示：認証未設定時も常時編集モードなので表示される） */}
          {is_edit_mode && (
            <button
              onClick={onOpenSecuritySettings}
              className="p-2 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-slate-200"
              title={auth_enabled ? 'パスワード・読み取りモード設定' : '読み取りモード・パスワード保護を有効化'}
            >
              <Shield className={`w-4 h-4 ${auth_enabled ? 'text-emerald-600' : 'text-slate-500'}`} />
            </button>
          )}

          <button
            onClick={onRefresh}
            disabled={isLoading}
            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
            title="更新"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
          </button>

          {is_edit_mode && (
            <button
              onClick={onOpenCreateSubnet}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">サブネット作成</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
