import React, { useState, useEffect } from 'react';
import { IPRequest, IPStatus } from '../types';
import { approveIPRequest, getFirstFreeIP } from '../api/client';
import { X, CheckCircle2, Sparkles, Pencil, Trash2, AlertTriangle } from 'lucide-react';

interface ApproveIPRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  request: IPRequest | null;
}

export const ApproveIPRequestModal: React.FC<ApproveIPRequestModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  request,
}) => {
  const [ipAddress, setIPAddress] = useState('');
  const [status, setStatus] = useState<IPStatus>('active');
  const [hostname, setHostname] = useState('');
  const [macAddress, setMACAddress] = useState('');
  const [owner, setOwner] = useState('');
  const [description, setDescription] = useState('');
  const [isAutoSuggested, setIsAutoSuggested] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reqType = request?.request_type || 'create';

  useEffect(() => {
    if (!isOpen || !request) return;

    setStatus(request.status || 'active');
    setHostname(request.hostname || '');
    setMACAddress(request.mac_address || '');
    setOwner(
      request.request_type === 'create'
        ? request.owner || request.requester_name || ''
        : request.owner || ''
    );
    setDescription(request.description || '');
    setError(null);

    if (request.request_type === 'update' || request.request_type === 'delete') {
      setIPAddress(request.requested_ip || request.current_address?.ip_address || '');
      setIsAutoSuggested(false);
    } else if (request.requested_ip) {
      setIPAddress(request.requested_ip);
      setIsAutoSuggested(false);
    } else {
      setIPAddress('');
      setIsAutoSuggested(true);
      getFirstFreeIP(request.subnet_id)
        .then((freeIP) => setIPAddress(freeIP))
        .catch(() => setError('空きIPの自動提案に失敗しました。手動で入力してください'));
    }
  }, [isOpen, request]);

  if (!isOpen || !request) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reqType === 'create' && !ipAddress.trim()) {
      setError('割り当てるIPアドレスを入力してください');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      if (reqType === 'delete') {
        await approveIPRequest(request.id);
      } else if (reqType === 'update') {
        await approveIPRequest(request.id, {
          status,
          hostname: hostname.trim(),
          mac_address: macAddress.trim(),
          owner: owner.trim(),
          description: description.trim(),
        });
      } else {
        await approveIPRequest(request.id, {
          ip_address: ipAddress.trim(),
          status,
          hostname: hostname.trim(),
          mac_address: macAddress.trim(),
          owner: owner.trim(),
          description: description.trim(),
        });
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: string } } }).response?.data?.error
          : undefined;
      setError(msg || '承認処理に失敗しました');
    } finally {
      setIsSubmitting(false);
    }
  };

  const headerConfig = {
    create: {
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-600" />,
      title: '新規登録依頼を承認して台帳に登録',
    },
    update: {
      icon: <Pencil className="w-4 h-4 text-indigo-600" />,
      title: '修正依頼を承認して台帳を更新',
    },
    delete: {
      icon: <Trash2 className="w-4 h-4 text-rose-600" />,
      title: '削除依頼を承認して台帳から削除',
    },
  }[reqType];

  const cur = request.current_address;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="approve-request-title"
    >
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center space-x-2">
            {headerConfig.icon}
            <h2 id="approve-request-title" className="text-base font-semibold text-slate-900">
              {headerConfig.title}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">依頼者</span>
              <span className="font-semibold text-slate-900">{request.requester_name}</span>
            </div>
            {request.subnet_name && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500">対象サブネット</span>
                <span className="font-mono font-semibold text-slate-800">
                  {request.subnet_name} ({request.subnet_cidr})
                </span>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}

          {reqType === 'delete' ? (
            <div className="space-y-3">
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl space-y-2 text-xs">
                <div className="flex items-center space-x-2 text-rose-800 font-bold text-sm">
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>IPアドレス <span className="font-mono">{ipAddress}</span> の登録を解除します</span>
                </div>
                <div className="text-rose-900/80 space-y-1 pt-1">
                  <div>ホスト名: {cur?.hostname || request.hostname || '-'}</div>
                  <div>MACアドレス: {cur?.mac_address || request.mac_address || '-'}</div>
                  <div>担当者: {cur?.owner || request.owner || '-'}</div>
                  <div>削除理由メモ: {request.description || '（記載なし）'}</div>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                承認するとこのIPアドレスは台帳から削除され、この依頼レコードも自動的に削除されます。
              </p>
            </div>
          ) : (
            <>
              {reqType === 'update' && cur && (
                <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl text-xs space-y-1">
                  <div className="font-bold text-indigo-900">現在の台帳情報（参考）</div>
                  <div className="text-slate-600 grid grid-cols-2 gap-1">
                    <span>ステータス: {cur.status.toUpperCase()}</span>
                    <span>ホスト名: {cur.hostname || '-'}</span>
                    <span>MAC: {cur.mac_address || '-'}</span>
                    <span>担当: {cur.owner || '-'}</span>
                  </div>
                  {cur.description && (
                    <div className="text-slate-500 truncate">用途: {cur.description}</div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      {reqType === 'update' ? '対象IPアドレス' : '割り当てIPアドレス'}{' '}
                      {reqType === 'create' && <span className="text-rose-500">*</span>}
                    </label>
                    {isAutoSuggested && (
                      <span className="inline-flex items-center space-x-1 text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                        <Sparkles className="w-3 h-3" />
                        <span>空きIP自動提案</span>
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    required={reqType === 'create'}
                    disabled={reqType === 'update'}
                    value={ipAddress}
                    onChange={(e) => setIPAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 disabled:text-slate-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    ステータス
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as IPStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="active">Active</option>
                    <option value="reserved">Reserved</option>
                    <option value="dhcp">DHCP</option>
                    <option value="offline">Offline</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    ホスト名
                  </label>
                  <input
                    type="text"
                    value={hostname}
                    onChange={(e) => setHostname(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    MACアドレス
                  </label>
                  <input
                    type="text"
                    value={macAddress}
                    onChange={(e) => setMACAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  担当者
                </label>
                <input
                  type="text"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  用途・備考
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-end space-x-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`inline-flex items-center space-x-1.5 px-5 py-2 text-sm font-medium text-white rounded-lg shadow-sm transition-colors disabled:opacity-50 ${
                reqType === 'delete'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : reqType === 'update'
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {reqType === 'delete' ? (
                <Trash2 className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {isSubmitting
                  ? '処理中...'
                  : reqType === 'delete'
                  ? '承認して削除'
                  : reqType === 'update'
                  ? '承認して更新'
                  : '承認して正式登録'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
