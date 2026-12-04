import axios from 'axios';
import {
  Subnet,
  IPAddress,
  DiscoveredHost,
  ScanStatusResult,
  DiscoveryResult,
  SinglePingResult,
  AuthStatus,
  IPRequest,
} from '../types';

const TOKEN_STORAGE_KEY = 'goipam_edit_token';

export const getStoredToken = (): string | null => localStorage.getItem(TOKEN_STORAGE_KEY);
export const setStoredToken = (token: string) => localStorage.setItem(TOKEN_STORAGE_KEY, token);
export const clearStoredToken = () => localStorage.removeItem(TOKEN_STORAGE_KEY);

let authRequiredHandler: (() => void) | null = null;
export const setOnAuthRequired = (handler: () => void) => {
  authRequiredHandler = handler;
};

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (
      err.response?.status === 401 &&
      err.response?.data?.code === 'EDIT_MODE_REQUIRED'
    ) {
      clearStoredToken();
      if (authRequiredHandler) {
        authRequiredHandler();
      }
    }
    return Promise.reject(err);
  }
);

// 認証・モード管理関連
export const getAuthStatus = async (): Promise<AuthStatus> => {
  const res = await api.get('/auth/status');
  return res.data;
};

export const setupAuth = async (data: {
  enable: boolean;
  password?: string;
}): Promise<AuthStatus & { token?: string }> => {
  const res = await api.post('/auth/setup', data);
  if (res.data.token) {
    setStoredToken(res.data.token);
  } else if (!res.data.auth_enabled) {
    clearStoredToken();
  }
  return res.data;
};

export const loginEditMode = async (
  password: string
): Promise<{ token: string; is_edit_mode: boolean }> => {
  const res = await api.post('/auth/login', { password });
  if (res.data.token) {
    setStoredToken(res.data.token);
  }
  return res.data;
};

export const updateEditPassword = async (data: {
  current_password?: string;
  new_password: string;
}): Promise<AuthStatus & { token?: string }> => {
  const res = await api.put('/auth/password', data);
  if (res.data.token) {
    setStoredToken(res.data.token);
  }
  return res.data;
};

export const disableAuth = async (currentPassword?: string): Promise<AuthStatus> => {
  const res = await api.post('/auth/disable', { current_password: currentPassword || '' });
  clearStoredToken();
  return res.data;
};

// サブネット関連
export const getSubnets = async (): Promise<Subnet[]> => {
  const res = await api.get('/subnets');
  return res.data;
};

export const getSubnet = async (id: number): Promise<Subnet> => {
  const res = await api.get(`/subnets/${id}`);
  return res.data;
};

export const createSubnet = async (data: {
  cidr: string;
  name: string;
  description?: string;
  vlan_id?: number | null;
  scan_enabled?: boolean;
  discover_enabled?: boolean;
  dhcp_start_ip?: string;
  dhcp_end_ip?: string;
}): Promise<Subnet> => {
  const res = await api.post('/subnets', data);
  return res.data;
};

export const updateSubnet = async (
  id: number,
  data: {
    name?: string;
    description?: string;
    vlan_id?: number | null;
    scan_enabled?: boolean;
    discover_enabled?: boolean;
    dhcp_start_ip?: string;
    dhcp_end_ip?: string;
  }
): Promise<Subnet> => {
  const res = await api.put(`/subnets/${id}`, data);
  return res.data;
};

export const deleteSubnet = async (id: number): Promise<void> => {
  await api.delete(`/subnets/${id}`);
};

export const getFirstFreeIP = async (subnetId: number): Promise<string> => {
  const res = await api.get(`/subnets/${subnetId}/first-free`);
  return res.data.first_free_ip;
};

// IPアドレス関連
export const getIPAddresses = async (subnetId: number): Promise<IPAddress[]> => {
  const res = await api.get(`/subnets/${subnetId}/addresses`);
  return res.data;
};

export const createIPAddress = async (
  subnetId: number,
  data: {
    ip_address: string;
    status: string;
    hostname?: string;
    mac_address?: string;
    description?: string;
    owner?: string;
  }
): Promise<IPAddress> => {
  const res = await api.post(`/subnets/${subnetId}/addresses`, data);
  return res.data;
};

export const updateIPAddress = async (
  id: number,
  data: {
    status?: string;
    hostname?: string;
    mac_address?: string;
    description?: string;
    owner?: string;
  }
): Promise<IPAddress> => {
  const res = await api.put(`/addresses/${id}`, data);
  return res.data;
};

export const deleteIPAddress = async (id: number): Promise<void> => {
  await api.delete(`/addresses/${id}`);
};

export const pingSingleIP = async (id: number): Promise<SinglePingResult> => {
  const res = await api.post(`/addresses/${id}/ping`);
  return res.data;
};

// スキャン & 探索
export const scanSubnetStatus = async (subnetId: number): Promise<ScanStatusResult> => {
  const res = await api.post(`/subnets/${subnetId}/scan-status`);
  return res.data;
};

export const discoverSubnet = async (subnetId: number): Promise<DiscoveryResult> => {
  const res = await api.post(`/subnets/${subnetId}/discover`);
  return res.data;
};

// 検出ホスト候補
export const getDiscoveredHosts = async (subnetId: number): Promise<DiscoveredHost[]> => {
  const res = await api.get(`/subnets/${subnetId}/discovered`);
  return res.data;
};

export const registerDiscoveredHost = async (
  id: number,
  data: {
    status?: string;
    hostname?: string;
    description?: string;
    owner?: string;
  }
): Promise<IPAddress> => {
  const res = await api.post(`/discovered/${id}/register`, data);
  return res.data;
};

export const deleteDiscoveredHost = async (id: number): Promise<void> => {
  await api.delete(`/discovered/${id}`);
};

export const clearDiscoveredHosts = async (subnetId: number): Promise<void> => {
  await api.delete(`/subnets/${subnetId}/discovered`);
};

export const batchDeleteDiscoveredHosts = async (ids: number[]): Promise<void> => {
  await api.post('/discovered/batch-delete', { ids });
};

// IP登録・修正・削除依頼関連
export const getIPRequests = async (params?: {
  subnet_id?: number;
  status?: 'pending' | 'rejected' | 'all';
}): Promise<IPRequest[]> => {
  const res = await api.get('/requests', { params });
  return res.data;
};

export const createIPRequest = async (data: {
  subnet_id?: number;
  request_type?: 'create' | 'update' | 'delete';
  target_address_id?: number;
  requested_ip?: string;
  status?: string;
  hostname?: string;
  mac_address?: string;
  requester_name: string;
  owner?: string;
  description?: string;
}): Promise<IPRequest> => {
  const res = await api.post('/requests', data);
  return res.data;
};

export const approveIPRequest = async (
  id: number,
  data?: {
    ip_address?: string;
    status?: string;
    hostname?: string;
    mac_address?: string;
    owner?: string;
    description?: string;
  }
): Promise<{ approved_type: string; address?: IPAddress }> => {
  const res = await api.post(`/requests/${id}/approve`, data || {});
  return res.data;
};

export const rejectIPRequest = async (
  id: number,
  rejectReason?: string
): Promise<IPRequest> => {
  const res = await api.post(`/requests/${id}/reject`, {
    reject_reason: rejectReason || '',
  });
  return res.data;
};

export const deleteIPRequest = async (id: number): Promise<void> => {
  await api.delete(`/requests/${id}`);
};

