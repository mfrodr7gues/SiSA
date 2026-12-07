  import {
    ActivityEnrollment,
    EventEnrollment,
    PaginatedResponse,
    RegistrationHistoryItem,
  } from '../types/events';
  import { apiRequest } from './httpClient';
  import {
    mapApiActivityRegistration,
    mapApiRegistration,
    mapApiRegistrationHistory,
    mapPaginatedResponse,
  } from './mappers';

  export async function listRegistrations(
    params?: { page?: number; event?: string; status?: string },
    signal?: AbortSignal
  ): Promise<PaginatedResponse<EventEnrollment>> {
    const data = await apiRequest<unknown>('/inscricoes/', {
      method: 'GET',
      query: {
        page: params?.page,
        event: params?.event,
        status: params?.status,
      },
      signal,
    });
    return mapPaginatedResponse(data, mapApiRegistration);
  }

  export async function listMyRegistrations(
    params?: { page?: number },
    signal?: AbortSignal
  ): Promise<PaginatedResponse<EventEnrollment>> {
    const data = await apiRequest<unknown>('/inscricoes/minhas/', {
      method: 'GET',
      query: { page: params?.page },
      signal,
    });
    return mapPaginatedResponse(data, mapApiRegistration);
  }

  export async function getRegistration(
    id: string,
    signal?: AbortSignal
  ): Promise<EventEnrollment> {
    const data = await apiRequest<unknown>(`/inscricoes/${encodeURIComponent(id)}/`, {
      method: 'GET',
      signal,
    });
    return mapApiRegistration(data);
  }

  export async function getRegistrationHistory(
    id: string,
    params?: { page?: number },
    signal?: AbortSignal
  ): Promise<PaginatedResponse<RegistrationHistoryItem>> {
    const data = await apiRequest<unknown>(
      `/inscricoes/${encodeURIComponent(id)}/historico/`,
      {
        method: 'GET',
        query: { page: params?.page },
        signal,
      }
    );
    return mapPaginatedResponse(data, mapApiRegistrationHistory);
  }

  export async function enrollInEvent(eventId: string): Promise<EventEnrollment> {
    const data = await apiRequest<unknown>('/inscricoes/realizar-inscricao/', {
      method: 'POST',
      body: { event: eventId },
    });
    return mapApiRegistration(data);
  }

  export async function enrollInActivity(
    registrationId: string,
    activityId: string
  ): Promise<ActivityEnrollment> {
    const data = await apiRequest<unknown>(
      `/inscricoes/${encodeURIComponent(registrationId)}/atividades/`,
      {
        method: 'POST',
        body: {
          subevent: activityId,
          activity: activityId,
        },
      }
    );
    return mapApiActivityRegistration(data);
  }

  export async function cancelRegistration(
    registrationId: string,
    reason?: string
  ): Promise<EventEnrollment> {
    const data = await apiRequest<unknown>(
      `/inscricoes/${encodeURIComponent(registrationId)}/cancelar/`,
      {
        method: 'POST',
        body: reason?.trim() ? { reason: reason.trim() } : {},
      }
    );
    return mapApiRegistration(data);
  }

  export async function reactivateRegistration(
    registrationId: string
  ): Promise<EventEnrollment> {
    const data = await apiRequest<unknown>(
      `/inscricoes/${encodeURIComponent(registrationId)}/reativar/`,
      {
        method: 'POST',
        body: {},
      }
    );
    return mapApiRegistration(data);
  }

  export async function listActivityRegistrations(
    params?: { page?: number; registration?: string; activity?: string },
    signal?: AbortSignal
  ): Promise<PaginatedResponse<ActivityEnrollment>> {
    const data = await apiRequest<unknown>('/inscricoes-atividades/', {
      method: 'GET',
      query: {
        page: params?.page,
        registration: params?.registration,
        subevent: params?.activity,
        activity: params?.activity,
      },
      signal,
    });
    return mapPaginatedResponse(data, mapApiActivityRegistration);
  }

  export async function getActivityRegistration(
    id: string,
    signal?: AbortSignal
  ): Promise<ActivityEnrollment> {
    const data = await apiRequest<unknown>(
      `/inscricoes-atividades/${encodeURIComponent(id)}/`,
      {
        method: 'GET',
        signal,
      }
    );
    return mapApiActivityRegistration(data);
  }

  export async function cancelActivityRegistration(
    id: string
  ): Promise<ActivityEnrollment> {
    const data = await apiRequest<unknown>(
      `/inscricoes-atividades/${encodeURIComponent(id)}/cancelar/`,
      {
        method: 'POST',
        body: {},
      }
    );
    return mapApiActivityRegistration(data);
  }
