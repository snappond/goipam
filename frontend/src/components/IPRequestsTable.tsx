import React, { useState } from 'react';
import { IPRequest } from '../types';
import { rejectIPRequest, deleteIPRequest } from '../api/client';
import { ApproveIPRequestModal } from './ApproveIPRequestModal';
import {
  Check,
  XCircle,
  Trash2,
  ClipboardList,
  Clock,
  Globe,
  User,
} from 'lucide-react';

interface IPRequestsTableProps {
  requests: IPRequest[];
  isEditMode: boolean;
  showSubnetColumn?: boolean;
  onRefresh: () => void;
  onOpenCreateRequest?: () => void;
}

export const IPRequestsTable: React.FC<IPRequestsTableProps> = ({
  requests,
  isEditMode,
  showSubnetColumn = false,
  onRefresh,
  onOpenCreateRequest,
}) => {
  const [approveTarget, setApproveTarget] = useState<IPRequest | null>(null);
  const [processingId, setProcessingId] = useState<number | null>(null);

  const handleReject = async (req: IPRequest) => {
    const reason = prompt(
      `「${req.requester_name}」さんからの依頼（${req.requested_ip || 'IPおまかせ'}）を却下しますか？\n却下理由がある場合は入力してください（空欄可）：`
    );
    if (reason === null) return;

    setProcessingId(req.id);
    try {
      await rejectIPRequest(req.id, reason);
      onRefresh();
    } catch {
      alert('却下処理に失敗しました');
    } finally {
      setProcessingId(null);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('この依頼レコードを削除しますか？')) return;
    setProcessingId(id);
    try {
      await deleteIPRequest(id);
      onRefresh();
    } catch {
      alert('削除に失敗しました');
    } finally {
      setProcessingId(null);
    }
  };

  const getRequestTypeBadge = (reqType: string) => {
    switch (reqType) {
      case 'update':
        return (
          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
            修正依頼
          </span>
        );
      case 'delete':
        return (
          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            削除依頼
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            新規登録
          </span>
        );
    }
  };

  const getRequestStatusBadge = (status: string) => {
    if (status === 'rejected') {
      return (
        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
          却下
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
        承認待ち
      </span>
    );
  };

  if (requests.length === 0) {
    return (
      <div className="text-center py-12 bg-white rounded-xl border border-slate-200">
        <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <h4 className="text-base font-semibold text-slate-700">承認待ちの依頼はありません</h4>
        <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
          読み取りモードのユーザーからIPアドレスの登録・修正・削除依頼が送信されると、ここに表示されます。
        </p>
        {onOpenCreateRequest && (
          <button
            onClick={onOpenCreateRequest}
            className="mt-4 inline-flex items-center space-x-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-sm transition-colors"
          >
            <span>新規IP登録を依頼する</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider text-left">
              <tr>
                <th className="px-5 py-3 font-semibold">種別 / 状態</th>
                {showSubnetColumn && <th className="px-5 py-3 font-semibold">サブネット</th>}
                <th className="px-5 py-3 font-semibold">対象 / 希望IP</th>
                <th className="px-5 py-3 font-semibold">ホスト名 / MAC</th>
                <th className="px-5 py-3 font-semibold">依頼者 / 担当</th>
                <th className="px-5 py-3 font-semibold">内容・メモ</th>
                <th className="px-5 py-3 font-semibold">依頼日時</th>
                {isEditMode && <th className="px-5 py-3 font-semibold text-right">操作</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {requests.map((req) => (
                <tr key={req.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <div className="flex flex-col items-start gap-1">
                      {getRequestTypeBadge(req.request_type)}
                      {getRequestStatusBadge(req.request_status)}
                    </div>
                  </td>
                  {showSubnetColumn && (
                    <td className="px-5 py-3.5 whitespace-nowrap text-xs">
                      <div className="font-semibold text-slate-800">{req.subnet_name || `#${req.subnet_id}`}</div>
                      <div className="font-mono text-slate-400">{req.subnet_cidr}</div>
                    </td>
                  )}
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    {req.requested_ip ? (
                      <span className="font-mono font-bold text-slate-900">{req.requested_ip}</span>
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-medium">
                        おまかせ（空きIP）
                      </span>
                    )}
                    <div className="text-[11px] text-slate-400 mt-0.5 uppercase">{req.status}</div>
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-xs">
                    {req.hostname ? (
                      <div className="flex items-center space-x-1 text-slate-800 font-medium">
                        <Globe className="w-3.5 h-3.5 text-slate-400" />
                        <span>{req.hostname}</span>
                      </div>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                    {req.mac_address && (
                      <div className="font-mono text-slate-400 mt-0.5">{req.mac_address}</div>
                    )}
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-xs">
                    <div className="flex items-center space-x-1 font-semibold text-slate-900">
                      <User className="w-3.5 h-3.5 text-blue-500" />
                      <span>{req.requester_name}</span>
                    </div>
                    {req.owner && req.owner !== req.requester_name && (
                      <div className="text-slate-400 mt-0.5">担当: {req.owner}</div>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600 max-w-xs">
                    <div className="line-clamp-2">{req.description || '-'}</div>
                    {req.request_status === 'rejected' && req.reject_reason && (
                      <div className="text-rose-600 mt-1">却下理由: {req.reject_reason}</div>
                    )}
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-xs text-slate-500">
                    <div className="flex items-center space-x-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span>{new Date(req.created_at).toLocaleString('ja-JP')}</span>
                    </div>
                  </td>
                  {isEditMode && (
                    <td className="px-5 py-3.5 whitespace-nowrap text-right">
                      {req.request_status === 'pending' ? (
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            onClick={() => setApproveTarget(req)}
                            disabled={processingId === req.id}
                            className={`inline-flex items-center space-x-1 px-2.5 py-1.5 text-white text-xs font-medium rounded-lg shadow-sm transition-colors disabled:opacity-50 ${
                              req.request_type === 'delete'
                                ? 'bg-rose-600 hover:bg-rose-700'
                                : req.request_type === 'update'
                                ? 'bg-indigo-600 hover:bg-indigo-700'
                                : 'bg-emerald-600 hover:bg-emerald-700'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {req.request_type === 'delete'
                                ? '承認・削除'
                                : req.request_type === 'update'
                                ? '承認・更新'
                                : '承認・登録'}
                            </span>
                          </button>
                          <button
                            onClick={() => handleReject(req)}
                            disabled={processingId === req.id}
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-medium rounded-lg border border-rose-200 transition-colors disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>却下</span>
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleDelete(req.id)}
                          disabled={processingId === req.id}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="依頼削除"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ApproveIPRequestModal
        isOpen={approveTarget !== null}
        onClose={() => setApproveTarget(null)}
        onSuccess={onRefresh}
        request={approveTarget}
      />
    </>
  );
};
