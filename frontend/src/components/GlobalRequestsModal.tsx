import React, { useState, useEffect } from 'react';
import { IPRequest, Subnet } from '../types';
import { getIPRequests } from '../api/client';
import { IPRequestsTable } from './IPRequestsTable';
import { X, ClipboardList, Send } from 'lucide-react';

interface GlobalRequestsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isEditMode: boolean;
  subnets: Subnet[];
  onDataChanged: () => void;
  onOpenCreateRequest: () => void;
}

export const GlobalRequestsModal: React.FC<GlobalRequestsModalProps> = ({
  isOpen,
  onClose,
  isEditMode,
  onDataChanged,
  onOpenCreateRequest,
}) => {
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [requests, setRequests] = useState<IPRequest[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchRequests = async () => {
    setIsLoading(true);
    try {
      const data = await getIPRequests({ status: filter });
      setRequests(data);
    } catch (err) {
      console.error('Failed to fetch IP requests', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchRequests();
    }
  }, [isOpen, filter]);

  if (!isOpen) return null;

  const handleRefresh = () => {
    fetchRequests();
    onDataChanged();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="global-requests-title"
    >
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      <div className="relative bg-slate-50 rounded-2xl shadow-2xl w-full max-w-5xl border border-slate-200 overflow-hidden max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-white">
          <div className="flex items-center space-x-2">
            <ClipboardList className="w-5 h-5 text-blue-600" />
            <h2 id="global-requests-title" className="text-base font-bold text-slate-900">
              IPアドレス登録依頼一覧
            </h2>
          </div>

          <div className="flex items-center space-x-3">
            <div className="flex bg-slate-100 p-0.5 rounded-lg text-xs font-medium">
              <button
                onClick={() => setFilter('pending')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  filter === 'pending'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                承認待ち
              </button>
              <button
                onClick={() => setFilter('all')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  filter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                すべて（履歴含む）
              </button>
            </div>

            {!isEditMode && (
              <button
                onClick={() => {
                  onClose();
                  onOpenCreateRequest();
                }}
                className="inline-flex items-center space-x-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-sm transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                <span>新規依頼を送る</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors"
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {isLoading ? (
            <div className="py-12 text-center">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-600 border-r-transparent" />
              <p className="text-xs text-slate-500 mt-2">読み込み中...</p>
            </div>
          ) : (
            <IPRequestsTable
              requests={requests}
              isEditMode={isEditMode}
              showSubnetColumn={true}
              onRefresh={handleRefresh}
              onOpenCreateRequest={
                !isEditMode
                  ? () => {
                      onClose();
                      onOpenCreateRequest();
                    }
                  : undefined
              }
            />
          )}
        </div>
      </div>
    </div>
  );
};
