import { api } from '../api';
import {
  AdminEventCancelRequest,
  AdminEventCapacityUpdateRequest,
  ApiEnvelope,
  GenericApiData,
} from '../../types/admin/adminOperations';

const unwrap = async <T>(request: Promise<{ data: ApiEnvelope<T> }>) => {
  const response = await request;
  return response.data;
};

export const adminOperationsService = {
  pauseEvent: (eventId: string) =>
    unwrap<GenericApiData>(api.post(`/events/admin/${eventId}/pause`)),

  resumeEvent: (eventId: string) =>
    unwrap<GenericApiData>(api.post(`/events/admin/${eventId}/resume`)),

  cancelEvent: (eventId: string, payload: AdminEventCancelRequest) =>
    unwrap<GenericApiData>(api.post(`/events/admin/${eventId}/cancel`, payload)),

  updateEventCapacity: (eventId: string, payload: AdminEventCapacityUpdateRequest) =>
    unwrap<GenericApiData>(api.patch(`/events/admin/${eventId}/capacity`, payload)),

  getCheckInLogs: (eventId: string) =>
    unwrap<GenericApiData>(api.get(`/tickets/admin/events/${eventId}/checkin-logs`)),

  getMyEvents: () =>
    unwrap<GenericApiData>(api.get('/events/admin/my-events')),

  getAdminAudit: (params?: Record<string, string | number | undefined>) =>
    unwrap<GenericApiData>(api.get('/tickets/admin/audit', { params })),
};
