import { AttendanceRecord, PaginatedResponse } from '../types/events';
import { apiDownloadBlob, apiRequest } from './httpClient';
import { mapApiAttendance, mapPaginatedResponse } from './mappers';

export async function listEventAttendances(
  params?: { page?: number; event?: string; registration?: string },
  signal?: AbortSignal
): Promise<PaginatedResponse<AttendanceRecord>> {
  const data = await apiRequest<unknown>('/frequencias-eventos/', {
    method: 'GET',
    query: {
      page: params?.page,
      event: params?.event,
      registration: params?.registration,
    },
    signal,
  });
  return mapPaginatedResponse(data, mapApiAttendance);
}

export async function registerEventAttendance(payload: {
  registration: string;
  present: boolean;
  confirmar?: boolean;
}): Promise<AttendanceRecord> {
  const data = await apiRequest<unknown>('/frequencias-eventos/', {
    method: 'POST',
    body: {
      registration: payload.registration,
      present: payload.present,
      confirmar: payload.confirmar ?? true,
    },
  });
  return mapApiAttendance(data);
}

export async function getEventAttendance(
  id: string,
  signal?: AbortSignal
): Promise<AttendanceRecord> {
  const data = await apiRequest<unknown>(
    `/frequencias-eventos/${encodeURIComponent(id)}/`,
    {
      method: 'GET',
      signal,
    }
  );
  return mapApiAttendance(data);
}

export async function listActivityAttendances(
  params?: { page?: number; activity?: string; registration?: string },
  signal?: AbortSignal
): Promise<PaginatedResponse<AttendanceRecord>> {
  const data = await apiRequest<unknown>('/frequencias-atividades/', {
    method: 'GET',
    query: {
      page: params?.page,
      subevent: params?.activity,
      activity: params?.activity,
      registration: params?.registration,
    },
    signal,
  });
  return mapPaginatedResponse(data, mapApiAttendance);
}

export async function registerActivityAttendance(payload: {
  registration: string;
  present: boolean;
  confirmar?: boolean;
}): Promise<AttendanceRecord> {
  const data = await apiRequest<unknown>('/frequencias-atividades/', {
    method: 'POST',
    body: {
      registration: payload.registration,
      subevent_registration: payload.registration,
      present: payload.present,
      confirmar: payload.confirmar ?? true,
    },
  });
  return mapApiAttendance(data);
}

export async function getActivityAttendance(
  id: string,
  signal?: AbortSignal
): Promise<AttendanceRecord> {
  const data = await apiRequest<unknown>(
    `/frequencias-atividades/${encodeURIComponent(id)}/`,
    {
      method: 'GET',
      signal,
    }
  );
  return mapApiAttendance(data);
}

export async function downloadEventAttendancePdf(
  eventId: string
): Promise<{ blob: Blob; filename: string }> {
  return apiDownloadBlob(`/listas-frequencia/${encodeURIComponent(eventId)}/`, {
    method: 'GET',
    fallbackFilename: `lista-frequencia-evento-${eventId}.pdf`,
  });
}

export async function downloadActivityAttendancePdf(
  activityId: string
): Promise<{ blob: Blob; filename: string }> {
  return apiDownloadBlob(
    `/listas-frequencia/atividades/${encodeURIComponent(activityId)}/`,
    {
      method: 'GET',
      fallbackFilename: `lista-frequencia-atividade-${activityId}.pdf`,
    }
  );
}
