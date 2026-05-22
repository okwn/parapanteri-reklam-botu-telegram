import axios from 'axios';

// Types
export interface Campaign {
  id: string;
  name: string;
  message: string;
  targetGroupId?: string;
  targetGroup?: { id: string; name: string };
  scheduledAt?: string;
  interval: 'once' | 'hourly' | 'daily' | 'weekly';
  isActive: boolean;
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  stats?: {
    totalSent: number;
    delivered: number;
    failed: number;
    pending: number;
  };
  createdAt: string;
  updatedAt: string;
  mediaFileId?: string | null;
  mediaType?: 'IMAGE' | 'VIDEO' | 'DOCUMENT' | null;
  buttonText?: string | null;
  buttonUrl?: string | null;
  parseMode?: 'NONE' | 'MARKDOWN' | 'HTML' | null;
}

export interface Group {
  id: string;
  name: string;
  telegramGroupId: string;
  memberCount?: number;
  isActive: boolean;
  createdAt: string;
}

export interface Post {
  id: string;
  campaignId: string;
  campaignName: string;
  groupId: string;
  groupName: string;
  message: string;
  status: 'PENDING' | 'DELIVERED' | 'FAILED' | 'PROCESSING';
  sentAt?: string;
  error?: string;
  createdAt: string;
}

export interface DeliveryLog {
  id: string;
  postId: string;
  groupId: string;
  groupName: string;
  status: 'PENDING' | 'PROCESSING' | 'DELIVERED' | 'FAILED';
  sentAt?: string;
  deliveredAt?: string;
  error?: string;
  retryCount: number;
  createdAt: string;
}

export interface SchedulerStatus {
  redisConnected: boolean;
  queueDepth: number;
  activeLocks: number;
  lastPublishAt?: string;
  lastPublishResult?: { success: boolean; message: string };
  workers: Array<{
    id: string;
    status: 'active' | 'idle' | 'error';
    currentJob?: string;
    startedAt: string;
  }>;
}

export interface Settings {
  globalRateLimit: number;
  defaultInterval: 'hourly' | 'daily' | 'weekly';
  defaultTimezone: string;
  failureRetryAttempts: number;
  failureRetryDelay: number;
}

export interface Admin {
  id: string;
  username: string;
  role: string;
  telegramId?: string;
  createdAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface DashboardStats {
  activeCampaigns: number;
  pausedCampaigns: number;
  totalSentToday: number;
  failedDeliveries: number;
  totalCampaigns: number;
  totalGroups: number;
}

// API Client
const api = axios.create({
  baseURL: (import.meta as unknown as { env: { VITE_API_URL?: string } }).env.VITE_API_URL || 'http://localhost:4201/api/v1',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// API Methods
export const campaignsApi = {
  list: (params?: Record<string, unknown>): Promise<PaginatedResponse<Campaign>> =>
    api.get('/campaigns', { params }).then(r => r.data),
  get: (id: string): Promise<{ data: Campaign }> =>
    api.get(`/campaigns/${id}`).then(r => r.data),
  create: (data: Partial<Campaign>): Promise<{ data: Campaign }> =>
    api.post('/campaigns', data).then(r => r.data),
  update: (id: string, data: Partial<Campaign>): Promise<{ data: Campaign }> =>
    api.patch(`/campaigns/${id}`, data).then(r => r.data),
  updateStatus: (id: string, isActive: boolean): Promise<{ data: Campaign }> =>
    api.patch(`/campaigns/${id}`, { isActive }).then(r => r.data),
  delete: (id: string): Promise<void> =>
    api.delete(`/campaigns/${id}`).then(r => r.data),
  testSend: (id: string, phoneNumber: string): Promise<{ success: boolean; message: string }> =>
    api.post(`/campaigns/${id}/test`, { phoneNumber }).then(r => r.data),
  validateMessage: (data: {
    messageText?: string;
    mediaFileId?: string;
    mediaType?: string;
    buttonText?: string;
    buttonUrl?: string;
    parseMode?: string;
  }): Promise<{ valid: boolean; errors?: Record<string, string>; warnings?: string[] }> =>
    api.post('/campaigns/validate-message', data).then(r => r.data),
  activate: (id: string): Promise<{ data: Campaign }> =>
    api.post(`/campaigns/${id}/activate`).then(r => r.data),
};

export const groupsApi = {
  list: (params?: Record<string, unknown>): Promise<PaginatedResponse<Group>> =>
    api.get('/groups', { params }).then(r => r.data),
  get: (id: string): Promise<{ data: Group }> =>
    api.get(`/groups/${id}`).then(r => r.data),
  create: (data: Partial<Group>): Promise<{ data: Group }> =>
    api.post('/groups', data).then(r => r.data),
  update: (id: string, data: Partial<Group>): Promise<{ data: Group }> =>
    api.patch(`/groups/${id}`, data).then(r => r.data),
  toggleActive: (id: string): Promise<{ data: Group }> =>
    api.post(`/groups/${id}/toggle`).then(r => r.data),
  delete: (id: string): Promise<void> =>
    api.delete(`/groups/${id}`).then(r => r.data),
};

export const postsApi = {
  list: (params?: Record<string, unknown>): Promise<PaginatedResponse<Post>> =>
    api.get('/posts', { params }).then(r => r.data),
  retry: (id: string): Promise<{ success: boolean }> =>
    api.post(`/posts/${id}/retry`).then(r => r.data),
  cancel: (id: string): Promise<void> =>
    api.post(`/posts/${id}/cancel`).then(r => r.data),
};

export const deliveryLogsApi = {
  list: (params?: Record<string, unknown>): Promise<PaginatedResponse<DeliveryLog>> =>
    api.get('/delivery-logs', { params }).then(r => r.data),
};

export const schedulerApi = {
  status: (): Promise<{ data: SchedulerStatus }> =>
    api.get('/scheduler/status').then(r => r.data),
  trigger: (): Promise<{ success: boolean; message: string }> =>
    api.post('/scheduler/trigger').then(r => r.data),
};

export const settingsApi = {
  get: (): Promise<{ data: Settings }> =>
    api.get('/settings').then(r => r.data),
  update: (data: Partial<Settings>): Promise<{ data: Settings }> =>
    api.patch('/settings', data).then(r => r.data),
};

export const dashboardApi = {
  stats: (): Promise<{ data: DashboardStats }> =>
    api.get('/dashboard/stats').then(r => r.data),
  recentCampaigns: (): Promise<{ data: Campaign[] }> =>
    api.get('/dashboard/recent-campaigns').then(r => r.data),
};

export const adminsApi = {
  list: (): Promise<{ data: Admin[] }> =>
    api.get('/admins').then(r => r.data),
  create: (data: Partial<Admin>): Promise<{ data: Admin }> =>
    api.post('/admins', data).then(r => r.data),
  update: (id: string, data: Partial<Admin>): Promise<{ data: Admin }> =>
    api.patch(`/admins/${id}`, data).then(r => r.data),
  delete: (id: string): Promise<void> =>
    api.delete(`/admins/${id}`).then(r => r.data),
};

export const authApi = {
  login: async (username: string, password: string) => {
    const response = await api.post('/auth/login', { username, password });
    if (response.data.token) {
      localStorage.setItem('token', response.data.token);
    }
    return response.data;
  },
  logout: () => api.post('/auth/logout').then(r => r.data),
  me: (): Promise<{ data: { id: string; username: string; role: string } }> =>
    api.get('/auth/me').then(r => r.data),
};

export default api;