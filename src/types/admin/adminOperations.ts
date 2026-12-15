export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  timestamp: string;
  statusCode: number;
  statusMessage: string;
}

export interface AdminEventCancelRequest {
  reason: string;
}

export interface AdminEventCapacityUpdateRequest {
  maxParticipants: number;
  reason: string;
}

export type GenericApiData = Record<string, unknown> | Array<Record<string, unknown>> | string | number | boolean | null;
