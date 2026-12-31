import { api } from '../api';

/**
 * Telefon bildirimleri (notification-service). Sayım ile gönderim sunucuda aynı alıcı listesini kullanır.
 * Bkz. docs/plan/nartgo-telefon-bildirimleri.md
 */
const ROOT = '/notifications/admin/broadcasts';

const unwrap = <T,>(response: { data: unknown }): T => (response.data as { data: T }).data;

export type BroadcastAudience = 'EVERYONE' | 'MEMBERS' | 'GUESTS' | 'SELECTED';
export type BroadcastPlatform = 'ALL' | 'IOS' | 'ANDROID';
export type BroadcastStatus = 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'SENT' | 'PARTIAL' | 'FAILED' | 'CANCELLED';

export interface AudienceCounts {
  devices: number;
  people: number;
  memberDevices: number;
  guestDevices: number;
  iosDevices: number;
  androidDevices: number;
  /** Son 30 günde uygulamayla bağlantı kuran telefonlar. */
  recentDevices: number;
  optedOutPeople: number;
  optedOutDevices: number;
  quietPeople: number;
  quietDevices: number;
  noDevicePeople: number;
}

/** Her üye tek kaleme girer; dört kalemin toplamı `members` eder. */
export interface MemberCoverage {
  days: number;
  members: number;
  reachable: number;
  optedOut: number;
  /** Son `days` günde uygulamayı açmış ama açık telefon kaydı yok. */
  openedNoPhone: number;
  notOpenedNoPhone: number;
}

export interface BroadcastResults {
  total: number;
  waiting: number;
  accepted: number;
  acceptedPeople: number;
  acceptedIos: number;
  acceptedAndroid: number;
  dead: number;
  rejected: number;
  temporary: number;
  unknown: number;
  stopped: number;
  opened: number;
}

export interface Broadcast {
  id: string;
  title: string;
  body: string;
  link: string;
  linkLabel: string | null;
  audience: BroadcastAudience;
  platform: BroadcastPlatform;
  urgent: boolean;
  emails: string[];
  status: BroadcastStatus;
  scheduledAt: string | null;
  counts: AudienceCounts;
  results: BroadcastResults;
  /** Alıcı listesi hazırlandı; `counts` ancak bundan sonra doludur. */
  prepared: boolean;
  failureReason: string | null;
  needsAttention: boolean;
  createdBy: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface BroadcastPage {
  items: Broadcast[];
  total: number;
  /** "Gördüm" denmemiş başarısız ya da eksik gönderim. */
  attention: number;
}

export interface AudienceQuery {
  audience: BroadcastAudience;
  platform: BroadcastPlatform;
  urgent: boolean;
  emails: string[];
  at: string | null;
}

export interface BroadcastRequest extends Omit<AudienceQuery, 'at'> {
  requestKey: string;
  title: string;
  body: string;
  link: string;
  linkLabel: string;
  action: 'DRAFT' | 'SCHEDULE' | 'SEND';
  scheduledAt: string | null;
  allowRepeat: boolean;
}

export interface TestDevice {
  model: string | null;
  platform: BroadcastPlatform;
  accepted: boolean;
  errorCode: string | null;
}

export const broadcastService = {
  async audience(q: AudienceQuery): Promise<AudienceCounts> {
    return unwrap(await api.post(`${ROOT}/audience`, q));
  },
  async coverage(): Promise<MemberCoverage> {
    return unwrap(await api.get(`${ROOT}/coverage`));
  },
  async list(params: { page: number; size: number; status?: BroadcastStatus[] }, config?: Record<string, unknown>): Promise<BroadcastPage> {
    return unwrap(await api.get(ROOT, { ...config, params: { ...params, status: params.status?.join(',') || undefined } }));
  },
  async get(id: string): Promise<Broadcast> {
    return unwrap(await api.get(`${ROOT}/${id}`));
  },
  async save(id: string | null, body: BroadcastRequest): Promise<Broadcast> {
    return unwrap(id ? await api.put(`${ROOT}/${id}`, body) : await api.post(ROOT, body));
  },
  async cancel(id: string): Promise<Broadcast> {
    return unwrap(await api.post(`${ROOT}/${id}/cancel`));
  },
  async acknowledge(id: string): Promise<Broadcast> {
    return unwrap(await api.post(`${ROOT}/${id}/acknowledge`));
  },
  async remove(id: string): Promise<void> {
    await api.delete(`${ROOT}/${id}`);
  },
  async test(body: { title: string; body: string; link: string }): Promise<TestDevice[]> {
    return unwrap(await api.post(`${ROOT}/test`, body));
  },
};
