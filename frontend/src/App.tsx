import { useState, useEffect, useCallback } from 'react';
import { Subnet, AuthStatus } from './types';
import {
  getSubnets,
  getAuthStatus,
  getIPRequests,
  clearStoredToken,
  setOnAuthRequired,
} from './api/client';
import { Navbar } from './components/Navbar';
import { SubnetList } from './components/SubnetList';
import { SubnetDetail } from './components/SubnetDetail';
import { CreateSubnetModal } from './components/CreateSubnetModal';
import { CreateIPModal } from './components/CreateIPModal';
import { InitialSetupModal } from './components/InitialSetupModal';
import { UnlockEditModal } from './components/UnlockEditModal';
import { SecuritySettingsModal } from './components/SecuritySettingsModal';
import { CreateIPRequestModal } from './components/CreateIPRequestModal';
import { GlobalRequestsModal } from './components/GlobalRequestsModal';
import { Lock, Send, ClipboardList } from 'lucide-react';

export function App() {
  const [subnets, setSubnets] = useState<Subnet[]>([]);
  const [selectedSubnet, setSelectedSubnet] = useState<Subnet | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreateSubnetOpen, setIsCreateSubnetOpen] = useState(false);
  const [isCreateIPOpen, setIsCreateIPOpen] = useState(false);

  // 認証・モード状態
  const [authLoaded, setAuthLoaded] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    auth_initialized: true,
    auth_enabled: false,
    is_edit_mode: true,
  });
  const [isUnlockOpen, setIsUnlockOpen] = useState(false);
  const [isSecurityOpen, setIsSecurityOpen] = useState(false);

  // IP登録依頼状態
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [isGlobalRequestsOpen, setIsGlobalRequestsOpen] = useState(false);
  const [isCreateRequestOpen, setIsCreateRequestOpen] = useState(false);
  const [requestPreset, setRequestPreset] = useState<{
    requested_ip?: string;
    hostname?: string;
    mac_address?: string;
    description?: string;
  } | undefined>(undefined);
  const [detailRefreshKey, setDetailRefreshKey] = useState(0);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const status = await getAuthStatus();
      setAuthStatus(status);
    } catch (err) {
      console.error('Failed to fetch auth status', err);
    } finally {
      setAuthLoaded(true);
    }
  }, []);

  const fetchPendingRequestsCount = useCallback(async () => {
    try {
      const reqs = await getIPRequests({ status: 'pending' });
      setPendingRequestCount(reqs.length);
    } catch (err) {
      console.error('Failed to fetch pending requests', err);
    }
  }, []);

  const fetchSubnets = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getSubnets();
      setSubnets(data);
      setSelectedSubnet((prev) => {
        if (!prev) return null;
        return data.find((s) => s.id === prev.id) || null;
      });
    } catch (err) {
      console.error('Failed to fetch subnets', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const refreshAll = useCallback(() => {
    fetchSubnets();
    fetchPendingRequestsCount();
    setDetailRefreshKey((k) => k + 1);
  }, [fetchSubnets, fetchPendingRequestsCount]);

  useEffect(() => {
    fetchAuthStatus();
    fetchSubnets();
    fetchPendingRequestsCount();
  }, [fetchAuthStatus, fetchSubnets, fetchPendingRequestsCount]);

  useEffect(() => {
    setOnAuthRequired(() => {
      setAuthStatus((prev) => ({ ...prev, is_edit_mode: false }));
      setIsUnlockOpen(true);
    });
  }, []);

  const handleLockEditMode = () => {
    clearStoredToken();
    setAuthStatus((prev) => ({
      ...prev,
      is_edit_mode: !prev.auth_enabled,
    }));
  };

  const handleOpenCreateRequest = (preset?: {
    requested_ip?: string;
    hostname?: string;
    mac_address?: string;
    description?: string;
  }) => {
    setRequestPreset(preset);
    setIsCreateRequestOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Navbar
        onOpenCreateSubnet={() => setIsCreateSubnetOpen(true)}
        onRefresh={refreshAll}
        isLoading={isLoading}
        selectedSubnetName={selectedSubnet ? `${selectedSubnet.name} (${selectedSubnet.cidr})` : undefined}
        onBackToHome={() => setSelectedSubnet(null)}
        authStatus={authStatus}
        pendingRequestCount={pendingRequestCount}
        onOpenUnlock={() => setIsUnlockOpen(true)}
        onLockEditMode={handleLockEditMode}
        onOpenSecuritySettings={() => setIsSecurityOpen(true)}
        onOpenRequests={() => setIsGlobalRequestsOpen(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
        {/* 読み取りモード案内バナー */}
        {authStatus.auth_enabled && !authStatus.is_edit_mode && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-center space-x-2">
              <Lock className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>
                現在は<strong>読み取りモード</strong>です。台帳の変更には編集パスワードが必要ですが、管理者へIP登録依頼を送信できます。
              </span>
            </div>
            <div className="flex items-center space-x-2 flex-shrink-0">
              {subnets.length > 0 && (
                <button
                  onClick={() => handleOpenCreateRequest()}
                  className="inline-flex items-center space-x-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg shadow-sm transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>IP登録を依頼</span>
                </button>
              )}
              <button
                onClick={() => setIsUnlockOpen(true)}
                className="px-3 py-1.5 bg-white hover:bg-amber-100 text-amber-900 font-semibold rounded-lg border border-amber-300 transition-colors"
              >
                編集モードに入る
              </button>
            </div>
          </div>
        )}

        {/* 編集モード時の承認待ちリクエスト通知バナー（サブネット一覧画面） */}
        {authStatus.is_edit_mode && pendingRequestCount > 0 && !selectedSubnet && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-blue-900">
            <div className="flex items-center space-x-2">
              <ClipboardList className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <span>
                承認待ちのIP登録依頼が <strong>{pendingRequestCount} 件</strong> あります。
              </span>
            </div>
            <button
              onClick={() => setIsGlobalRequestsOpen(true)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg shadow-sm transition-colors whitespace-nowrap"
            >
              依頼を確認・承認する
            </button>
          </div>
        )}

        {selectedSubnet ? (
          <SubnetDetail
            subnet={selectedSubnet}
            onBack={() => setSelectedSubnet(null)}
            onOpenCreateIP={() => setIsCreateIPOpen(true)}
            onSubnetUpdated={refreshAll}
            isEditMode={authStatus.is_edit_mode}
            authEnabled={authStatus.auth_enabled}
            onOpenCreateRequest={handleOpenCreateRequest}
            onRequestsUpdated={fetchPendingRequestsCount}
            refreshKey={detailRefreshKey}
          />
        ) : (
          <SubnetList
            subnets={subnets}
            onSelectSubnet={(subnet) => setSelectedSubnet(subnet)}
            onRefresh={refreshAll}
            isEditMode={authStatus.is_edit_mode}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        GoIPAM - Lightweight IPv4 Address Management System (Inspired by phpIPAM)
      </footer>

      {/* 初期セットアップモーダル */}
      {authLoaded && !authStatus.auth_initialized && (
        <InitialSetupModal
          isOpen={true}
          onCompleted={(next) => setAuthStatus(next)}
        />
      )}

      {/* 編集モード解除モーダル */}
      <UnlockEditModal
        isOpen={isUnlockOpen}
        onClose={() => setIsUnlockOpen(false)}
        onUnlocked={() => {
          fetchAuthStatus();
          refreshAll();
        }}
      />

      {/* セキュリティ設定モーダル */}
      <SecuritySettingsModal
        isOpen={isSecurityOpen}
        onClose={() => setIsSecurityOpen(false)}
        authStatus={authStatus}
        onUpdated={(next) => setAuthStatus(next)}
      />

      {/* サブネット作成モーダル */}
      <CreateSubnetModal
        isOpen={isCreateSubnetOpen}
        onClose={() => setIsCreateSubnetOpen(false)}
        onSuccess={refreshAll}
      />

      {/* IP新規割り当てモーダル */}
      {selectedSubnet && (
        <CreateIPModal
          isOpen={isCreateIPOpen}
          onClose={() => setIsCreateIPOpen(false)}
          onSuccess={refreshAll}
          subnetId={selectedSubnet.id}
        />
      )}

      {/* IP登録依頼送信モーダル */}
      <CreateIPRequestModal
        isOpen={isCreateRequestOpen}
        onClose={() => setIsCreateRequestOpen(false)}
        onSuccess={() => {
          fetchPendingRequestsCount();
          setDetailRefreshKey((k) => k + 1);
        }}
        subnets={subnets}
        defaultSubnetId={selectedSubnet?.id}
        preset={requestPreset}
      />

      {/* グローバル登録依頼一覧モーダル */}
      <GlobalRequestsModal
        isOpen={isGlobalRequestsOpen}
        onClose={() => setIsGlobalRequestsOpen(false)}
        isEditMode={authStatus.is_edit_mode}
        subnets={subnets}
        onDataChanged={refreshAll}
        onOpenCreateRequest={() => handleOpenCreateRequest()}
      />
    </div>
  );
}

export default App;
