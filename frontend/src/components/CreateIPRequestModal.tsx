import React, { useState, useEffect } from 'react';
import { Subnet, IPAddress, IPStatus, RequestType } from '../types';
import { createIPRequest, getFirstFreeIP } from '../api/client';
import {
  X,
  Send,
  Sparkles,
  UserCheck,
  Server,
  Hash,
  FileText,
  Pencil,
  Trash2,
  Wifi,
} from 'lucide-react';

export interface RequestModalPreset {
  request_type?: RequestType;
  target_address?: IPAddress;
  requested_ip?: string;
  hostname?: string;
  mac_address?: string;
  description?: string;
}

interface CreateIPRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  subnets: Subnet[];
  defaultSubnetId?: number;
  preset?: RequestModalPreset;
}

export const CreateIPRequestModal: React.FC<CreateIPRequestModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  subnets,
  defaultSubnetId,
  preset,
}) => {
  const mode: RequestType = preset?.request_type || 'create';
  const targetAddr = preset?.target_address;

  const [subnetId, setSubnetId] = useState<number>(defaultSubnetId || 0);
  const [requestedIP, setRequestedIP] = useState('');
  const [status, setStatus] = useState<IPStatus>('active');
  const [hostname, setHostname] = useState('');
  const [macAddress, setMACAddress] = useState('');
  const [requesterName, setRequesterName] = useState('');
  const [owner, setOwner] = useState('');
  const [description, setDescription] = useState('');
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setError(null);
    setRequesterName('');

    if (mode === 'update' && targetAddr) {
      setSubnetId(targetAddr.subnet_id);
      setRequestedIP(targetAddr.ip_address);
      setStatus(targetAddr.status);
      setHostname(targetAddr.hostname || '');
      setMACAddress(targetAddr.mac_address || '');
      setOwner(targetAddr.owner || '');
      setDescription(targetAddr.description || '');
    } else if (mode === 'delete' && targetAddr) {
      setSubnetId(targetAddr.subnet_id);
      setRequestedIP(targetAddr.ip_address);
      setStatus(targetAddr.status);
      setHostname(targetAddr.hostname || '');
      setMACAddress(targetAddr.mac_address || '');
      setOwner(targetAddr.owner || '');
      setDescription('');
    } else {
      const initialSubnetId =
        defaultSubnetId || (subnets.length > 0 ? subnets[0].id : 0);
      setSubnetId(initialSubnetId);
      setRequestedIP(preset?.requested_ip || '');
      setStatus('active');
      setHostname(preset?.hostname || '');
      setMACAddress(preset?.mac_address || '');
      setOwner('');
      setDescription(preset?.description || '');
    }
  }, [isOpen, mode, targetAddr, defaultSubnetId, subnets, preset]);

  if (!isOpen) return null;

  const handleSuggestFreeIP = async () => {
    if (!subnetId) return;
    setIsSuggesting(true);
    setError(null);
    try {
      const freeIP = await getFirstFreeIP(subnetId);
      setRequestedIP(freeIP);
    } catch {
      setError('空きIPの取得に失敗しました');
    } finally {
      setIsSuggesting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'create' && !subnetId) {
      setError('対象サブネットを選択してください');
      return;
    }
    if (!requesterName.trim()) {
      setError('依頼者名を入力してください');
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'create') {
        await createIPRequest({
          request_type: 'create',
          subnet_id: subnetId,
          requested_ip: requestedIP.trim() || undefined,
          status,
          hostname: hostname.trim() || undefined,
          mac_address: macAddress.trim() || undefined,
          requester_name: requesterName.trim(),
          owner: owner.trim() || undefined,
          description: description.trim() || undefined,
        });
      } else if (mode === 'update' && targetAddr) {
        await createIPRequest({
          request_type: 'update',
          target_address_id: targetAddr.id,
          status,
          hostname: hostname.trim(),
          mac_address: macAddress.trim(),
          requester_name: requesterName.trim(),
          owner: owner.trim(),
          description: description.trim(),
        });
      } else if (mode === 'delete' && targetAddr) {
        await createIPRequest({
          request_type: 'delete',
          target_address_id: targetAddr.id,
          requester_name: requesterName.trim(),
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
      setError(msg || '依頼の送信に失敗しました');
    } finally {
      setIsSubmitting(false);
    }
  };

  const titleConfig = {
    create: {
      icon: <Send className="w-4 h-4 text-blue-600" />,
      title: 'IPアドレス新規登録を依頼',
      btnText: '登録依頼を送信',
      btnColor: 'bg-blue-600 hover:bg-blue-700',
    },
    update: {
      icon: <Pencil className="w-4 h-4 text-indigo-600" />,
      title: 'IPアドレス情報の修正を依頼',
      btnText: '修正依頼を送信',
      btnColor: 'bg-indigo-600 hover:bg-indigo-700',
    },
    delete: {
      icon: <Trash2 className="w-4 h-4 text-rose-600" />,
      title: 'IPアドレスの削除を依頼',
      btnText: '削除依頼を送信',
      btnColor: 'bg-rose-600 hover:bg-rose-700',
    },
  }[mode];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-request-title"
    >
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center space-x-2">
            {titleConfig.icon}
            <h2 id="create-request-title" className="text-base font-semibold text-slate-900">
              {titleConfig.title}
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
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}

          {/* 修正・削除対象IPカード */}
          {(mode === 'update' || mode === 'delete') && targetAddr && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                mode === 'delete'
                  ? 'bg-rose-50/70 border-rose-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center space-x-2">
                <Wifi className={`w-4 h-4 ${mode === 'delete' ? 'text-rose-500' : 'text-slate-400'}`} />
                <span className="font-mono font-bold text-sm text-slate-900">
                  {targetAddr.ip_address}
                </span>
                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium uppercase text-slate-600">
                  {targetAddr.status}
                </span>
              </div>
              {mode === 'delete' && (
                <div className="text-slate-600 pt-1 space-y-0.5">
                  <div>ホスト名: {targetAddr.hostname || '-'} / MAC: {targetAddr.mac_address || '-'}</div>
                  <div>担当者: {targetAddr.owner || '-'} / 用途: {targetAddr.description || '-'}</div>
                </div>
              )}
            </div>
          )}

          {mode === 'create' && (
            <>
              <p className="text-xs text-slate-600 bg-blue-50 border border-blue-200 rounded-lg p-3">
                編集権限を持つ担当者へIPアドレスの新規登録依頼を送信します。希望IPを空欄にすると「空きIPをおまかせ」として申請できます。
              </p>

              {/* 対象サブネット */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  対象サブネット <span className="text-rose-500">*</span>
                </label>
                <select
                  value={subnetId}
                  onChange={(e) => setSubnetId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {subnets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.cidr})
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {mode === 'create' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  希望IPアドレス（空欄でおまかせ）
                </label>
                <div className="flex space-x-2">
                  <input
                    type="text"
                    value={requestedIP}
                    onChange={(e) => setRequestedIP(e.target.value)}
                    placeholder="例: 192.168.1.50（空欄可）"
                    className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={handleSuggestFreeIP}
                    disabled={isSuggesting || !subnetId}
                    className="inline-flex items-center space-x-1 px-2.5 py-2 text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
                    title="最初の空きIP候補を入力"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>候補</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  希望ステータス
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as IPStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="active">Active</option>
                  <option value="reserved">Reserved</option>
                  <option value="dhcp">DHCP</option>
                </select>
              </div>
            </div>
          )}

          {mode === 'update' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                変更後の管理ステータス
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as IPStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="active">Active（使用中）</option>
                <option value="reserved">Reserved（予約済み）</option>
                <option value="dhcp">DHCP（動的割当）</option>
                <option value="offline">Offline（無効）</option>
              </select>
            </div>
          )}

          {/* 依頼者名 & 担当者 */}
          <div className={mode === 'delete' ? '' : 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5 flex items-center space-x-1">
                <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  依頼者名 <span className="text-rose-500">*</span>
                </span>
              </label>
              <input
                type="text"
                required
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                placeholder="例: 佐藤 健太"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {mode !== 'delete' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {mode === 'update' ? '変更後の担当者・部署' : '機器の担当者・部署（任意）'}
                </label>
                <input
                  type="text"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  placeholder={mode === 'create' ? '未入力時は依頼者名を使用' : '例: 山田 太郎'}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}
          </div>

          {mode !== 'delete' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5 flex items-center space-x-1">
                  <Server className="w-3.5 h-3.5 text-slate-400" />
                  <span>{mode === 'update' ? '変更後のホスト名' : 'ホスト名'}</span>
                </label>
                <input
                  type="text"
                  value={hostname}
                  onChange={(e) => setHostname(e.target.value)}
                  placeholder="例: app-server-02"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5 flex items-center space-x-1">
                  <Hash className="w-3.5 h-3.5 text-slate-400" />
                  <span>{mode === 'update' ? '変更後のMACアドレス' : 'MACアドレス'}</span>
                </label>
                <input
                  type="text"
                  value={macAddress}
                  onChange={(e) => setMACAddress(e.target.value)}
                  placeholder="例: aa:bb:cc:dd:ee:ff"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* 用途・メモ / 削除理由 */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5 flex items-center space-x-1">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {mode === 'delete'
                  ? '削除理由・メモ'
                  : mode === 'update'
                  ? '変更後の用途・備考'
                  : '用途・依頼メモ'}
              </span>
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                mode === 'delete'
                  ? '例: サーバー廃棄・環境終了のため登録解除希望'
                  : '設置場所やサーバーの用途、変更理由などを記入'
              }
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
          </div>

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
              disabled={isSubmitting || (mode === 'create' && subnets.length === 0)}
              className={`inline-flex items-center space-x-1.5 px-5 py-2 text-sm font-medium text-white rounded-lg shadow-sm transition-colors disabled:opacity-50 ${titleConfig.btnColor}`}
            >
              {titleConfig.icon && <span className="text-white [&>svg]:text-white">{titleConfig.icon}</span>}
              <span>{isSubmitting ? '送信中...' : titleConfig.btnText}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
