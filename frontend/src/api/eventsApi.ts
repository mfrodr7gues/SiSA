
import {
  EventSessionItem,
  PaginatedResponse,
  ScientificEvent,
  SubEvent,
} from '../types/events';
import { apiRequest } from './httpClient';
import {
  mapApiEvent,
  mapApiSession,
  mapApiSubevent,
  mapPaginatedResponse,
} from './mappers';

export interface EventQueryParams {
  incluir_excluidos?: boolean;
  page?: number;
  search?: string;
  status?: string;
  type?: string;
}

export interface EventMutationInput {
  title: string;
  description: string;
  type: string;
  area?: string;
  location: string;
  start_at: string;
  end_at: string;
  registration_start: string;
  registration_end: string;
  capacity: number;
  workload_minutes?: number;
  organizer?: string;
  bannerFile?: File | null;
}

export interface ActivityMutationInput {
  event: string;
  title: string;
  description: string;
  type?: string;
  location: string;
  start_at: string;
  end_at: string;
  registration_start?: string;
  registration_end?: string;
  capacity: number;
  workload_minutes?: number;
}

export interface SessionMutationInput {
  event?: string;
  activity?: string;
  title?: string;
  start_at: string;
  end_at: string;
  location?: string;
}

/**
 * Monta os dados do evento utilizando os nomes de campos
 * esperados pelo backend.
 *
 * O backend exige multipart/form-data para receber a capa.
 */
function buildEventRequestBody(
  input: Partial<EventMutationInput>
): FormData | Record<string, unknown> {
  const fields: Record<string, unknown> = {};

  if (input.title !== undefined) {
    fields.title = input.title.trim();
  }

  if (input.description !== undefined) {
    fields.description = input.description.trim();
  }

  if (input.type !== undefined) {
    fields.event_type = input.type.trim();
  }

  if (input.area !== undefined && input.area.trim()) {
    fields.area = input.area.trim();
  }

  if (input.location !== undefined) {
    fields.location = input.location.trim();
  }

  if (input.start_at !== undefined) {
    fields.starts_at = input.start_at;
  }

  if (input.end_at !== undefined) {
    fields.ends_at = input.end_at;
  }

  if (input.registration_start !== undefined) {
    fields.registration_opens_at = input.registration_start;
  }

  if (input.registration_end !== undefined) {
    fields.registration_closes_at = input.registration_end;
  }

  if (input.capacity !== undefined) {
    fields.capacity = Number(input.capacity);
  }

  if (input.workload_minutes !== undefined) {
    fields.workload_minutes = Math.max(
      0,
      Math.round(Number(input.workload_minutes))
    );
  }

  if (input.organizer !== undefined && input.organizer.trim()) {
    fields.organizer = input.organizer.trim();
  }

  if (input.bannerFile instanceof File) {
    const formData = new FormData();

    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined && value !== null) {
        formData.append(key, String(value));
      }
    }

    formData.append('cover', input.bannerFile);

    return formData;
  }

  return fields;
}

export async function listEvents(
  params?: EventQueryParams,
  signal?: AbortSignal
): Promise<PaginatedResponse<ScientificEvent>> {
  const data = await apiRequest<unknown>('/eventos/', {
    method: 'GET',
    query: {
      incluir_excluidos: params?.incluir_excluidos,
      page: params?.page,
      search: params?.search?.trim() || undefined,
      status: params?.status || undefined,
      type: params?.type || undefined,
    },
    signal,
  });

  return mapPaginatedResponse(data, mapApiEvent);
}

export async function createEvent(
  input: EventMutationInput
): Promise<ScientificEvent> {
  if (!(input.bannerFile instanceof File)) {
    throw new Error('Selecione uma imagem de capa para o evento.');
  }

  if (!input.organizer?.trim()) {
    throw new Error('Não foi possível identificar a organizadora.');
  }

  const data = await apiRequest<unknown>('/eventos/', {
    method: 'POST',
    body: buildEventRequestBody(input),
  });

  return mapApiEvent(data);
}

export async function getEvent(
  id: string,
  signal?: AbortSignal
): Promise<ScientificEvent> {
  const data = await apiRequest<unknown>(
    `/eventos/${encodeURIComponent(id)}/`,
    {
      method: 'GET',
      signal,
    }
  );

  return mapApiEvent(data);
}

export async function updateEvent(
  id: string,
  input: EventMutationInput
): Promise<ScientificEvent> {
  // A transferência de responsabilidade utiliza rota administrativa própria.
  const { organizer: _ignoredOrganizer, ...editableInput } = input;
  void _ignoredOrganizer;

  const data = await apiRequest<unknown>(
    `/eventos/${encodeURIComponent(id)}/`,
    {
      method: 'PATCH',
      body: buildEventRequestBody(editableInput),
    }
  );

  return mapApiEvent(data);
}

export async function patchEvent(
  id: string,
  input: Partial<EventMutationInput>
): Promise<ScientificEvent> {
  // A transferência de responsabilidade utiliza rota administrativa própria.
  const { organizer: _ignoredOrganizer, ...editableInput } = input;
  void _ignoredOrganizer;

  const data = await apiRequest<unknown>(
    `/eventos/${encodeURIComponent(id)}/`,
    {
      method: 'PATCH',
      body: buildEventRequestBody(editableInput),
    }
  );

  return mapApiEvent(data);
}

export async function deleteEvent(id: string): Promise<void> {
  await apiRequest<void>(`/eventos/${encodeURIComponent(id)}/`, {
    method: 'DELETE',
  });
}

export async function cancelEvent(
  id: string,
  reason?: string
): Promise<ScientificEvent> {
  const data = await apiRequest<unknown>(
    `/eventos/${encodeURIComponent(id)}/cancelar/`,
    {
      method: 'POST',
      body: reason?.trim() ? { reason: reason.trim() } : {},
    }
  );

  return mapApiEvent(data);
}

export async function listActivities(
  params?: { event?: string; page?: number },
  signal?: AbortSignal
): Promise<PaginatedResponse<SubEvent>> {
  const data = await apiRequest<unknown>('/atividades/', {
    method: 'GET',
    query: {
      event: params?.event,
      page: params?.page,
    },
    signal,
  });

  return mapPaginatedResponse(data, mapApiSubevent);
}

export async function createActivity(
  input: ActivityMutationInput
): Promise<SubEvent> {
  const body: Record<string, unknown> = {
    event: input.event,
    title: input.title.trim(),
    description: input.description.trim(),
    location: input.location.trim(),
    starts_at: input.start_at,
    ends_at: input.end_at,
    capacity: Number(input.capacity),
  };

  if (input.type?.trim()) {
    body.type = input.type.trim();
  }

  if (input.registration_start) {
    body.registration_start = input.registration_start;
  }

  if (input.registration_end) {
    body.registration_end = input.registration_end;
  }

  if (input.workload_minutes !== undefined) {
    body.workload_minutes = Math.max(
      0,
      Math.round(Number(input.workload_minutes))
    );
  }

  const data = await apiRequest<unknown>('/atividades/', {
    method: 'POST',
    body,
  });

  return mapApiSubevent(data);
}

export async function getActivity(
  id: string,
  signal?: AbortSignal
): Promise<SubEvent> {
  const data = await apiRequest<unknown>(
    `/atividades/${encodeURIComponent(id)}/`,
    {
      method: 'GET',
      signal,
    }
  );

  return mapApiSubevent(data);
}

export async function updateActivity(
  id: string,
  input: ActivityMutationInput
): Promise<SubEvent> {
  const body: Record<string, unknown> = {
    event: input.event,
    title: input.title.trim(),
    description: input.description.trim(),
    location: input.location.trim(),
    starts_at: input.start_at,
    ends_at: input.end_at,
    capacity: Number(input.capacity),
  };

  if (input.type?.trim()) {
    body.type = input.type.trim();
  }

  if (input.registration_start) {
    body.registration_start = input.registration_start;
  }

  if (input.registration_end) {
    body.registration_end = input.registration_end;
  }

  if (input.workload_minutes !== undefined) {
    body.workload_minutes = Math.max(
      0,
      Math.round(Number(input.workload_minutes))
    );
  }

  const data = await apiRequest<unknown>(
    `/atividades/${encodeURIComponent(id)}/`,
    {
      method: 'PUT',
      body,
    }
  );

  return mapApiSubevent(data);
}

export async function patchActivity(
  id: string,
  input: Partial<ActivityMutationInput>
): Promise<SubEvent> {
  const data = await apiRequest<unknown>(
    `/atividades/${encodeURIComponent(id)}/`,
    {
      method: 'PATCH',
      body: input,
    }
  );

  return mapApiSubevent(data);
}

export async function deleteActivity(id: string): Promise<void> {
  await apiRequest<void>(`/atividades/${encodeURIComponent(id)}/`, {
    method: 'DELETE',
  });
}

export async function cancelActivity(
  id: string,
  reason?: string
): Promise<SubEvent> {
  const data = await apiRequest<unknown>(
    `/atividades/${encodeURIComponent(id)}/cancelar/`,
    {
      method: 'POST',
      body: reason?.trim() ? { reason: reason.trim() } : {},
    }
  );

  return mapApiSubevent(data);
}

export async function listEventSessions(
  params?: { event?: string; page?: number },
  signal?: AbortSignal
): Promise<PaginatedResponse<EventSessionItem>> {
  const data = await apiRequest<unknown>('/sessoes-eventos/', {
    method: 'GET',
    query: {
      event: params?.event,
      page: params?.page,
    },
    signal,
  });

  return mapPaginatedResponse(data, (item) =>
    mapApiSession(item, 'event')
  );
}

export async function createEventSession(
  input: SessionMutationInput
): Promise<EventSessionItem> {
  const data = await apiRequest<unknown>('/sessoes-eventos/', {
    method: 'POST',
    body: {
      event: input.event,
      title: input.title?.trim() || undefined,
      starts_at: input.start_at,
      ends_at: input.end_at,
      location: input.location?.trim() || undefined,
    },
  });

  return mapApiSession(data, 'event');
}

export async function getEventSession(
  id: string,
  signal?: AbortSignal
): Promise<EventSessionItem> {
  const data = await apiRequest<unknown>(
    `/sessoes-eventos/${encodeURIComponent(id)}/`,
    {
      method: 'GET',
      signal,
    }
  );

  return mapApiSession(data, 'event');
}

export async function replaceEventSession(
  id: string,
  input: SessionMutationInput
): Promise<EventSessionItem> {
  const data = await apiRequest<unknown>(
    `/sessoes-eventos/${encodeURIComponent(id)}/`,
    {
      method: 'PUT',
      body: {
        event: input.event,
        title: input.title?.trim() || undefined,
        starts_at: input.start_at,
        ends_at: input.end_at,
        location: input.location?.trim() || undefined,
      },
    }
  );

  return mapApiSession(data, 'event');
}

export async function updateEventSession(
  id: string,
  input: Partial<SessionMutationInput>
): Promise<EventSessionItem> {
  const body: Record<string, unknown> = {};

  if (input.event !== undefined) {
    body.event = input.event;
  }

  if (input.title !== undefined) {
    body.title = input.title.trim();
  }

  if (input.start_at !== undefined) {
    body.starts_at = input.start_at;
  }

  if (input.end_at !== undefined) {
    body.ends_at = input.end_at;
  }

  if (input.location !== undefined) {
    body.location = input.location.trim();
  }

  const data = await apiRequest<unknown>(
    `/sessoes-eventos/${encodeURIComponent(id)}/`,
    {
      method: 'PATCH',
      body,
    }
  );

  return mapApiSession(data, 'event');
}

export async function deleteEventSession(id: string): Promise<void> {
  await apiRequest<void>(
    `/sessoes-eventos/${encodeURIComponent(id)}/`,
    {
      method: 'DELETE',
    }
  );
}

export async function listActivitySessions(
  params?: { activity?: string; page?: number },
  signal?: AbortSignal
): Promise<PaginatedResponse<EventSessionItem>> {
  const data = await apiRequest<unknown>('/sessoes-atividades/', {
    method: 'GET',
    query: {
      subevent: params?.activity,
      page: params?.page,
    },
    signal,
  });

  return mapPaginatedResponse(data, (item) =>
    mapApiSession(item, 'activity')
  );
}

export async function createActivitySession(
  input: SessionMutationInput
): Promise<EventSessionItem> {
  const activityId = input.activity;

  const data = await apiRequest<unknown>('/sessoes-atividades/', {
    method: 'POST',
    body: {
      activity: activityId,
      subevent: activityId,
      title: input.title?.trim() || undefined,
      starts_at: input.start_at,
      ends_at: input.end_at,
      location: input.location?.trim() || undefined,
    },
  });

  return mapApiSession(data, 'activity');
}

export async function getActivitySession(
  id: string,
  signal?: AbortSignal
): Promise<EventSessionItem> {
  const data = await apiRequest<unknown>(
    `/sessoes-atividades/${encodeURIComponent(id)}/`,
    {
      method: 'GET',
      signal,
    }
  );

  return mapApiSession(data, 'activity');
}

export async function replaceActivitySession(
  id: string,
  input: SessionMutationInput
): Promise<EventSessionItem> {
  const activityId = input.activity;

  const data = await apiRequest<unknown>(
    `/sessoes-atividades/${encodeURIComponent(id)}/`,
    {
      method: 'PUT',
      body: {
        activity: activityId,
        subevent: activityId,
        title: input.title?.trim() || undefined,
        starts_at: input.start_at,
        ends_at: input.end_at,
        location: input.location?.trim() || undefined,
      },
    }
  );

  return mapApiSession(data, 'activity');
}

export async function updateActivitySession(
  id: string,
  input: Partial<SessionMutationInput>
): Promise<EventSessionItem> {
  const body: Record<string, unknown> = {};

  if (input.activity !== undefined) {
    body.activity = input.activity;
    body.subevent = input.activity;
  }

  if (input.title !== undefined) {
    body.title = input.title.trim();
  }

  if (input.start_at !== undefined) {
    body.starts_at = input.start_at;
  }

  if (input.end_at !== undefined) {
    body.ends_at = input.end_at;
  }

  if (input.location !== undefined) {
    body.location = input.location.trim();
  }

  const data = await apiRequest<unknown>(
    `/sessoes-atividades/${encodeURIComponent(id)}/`,
    {
      method: 'PATCH',
      body,
    }
  );

  return mapApiSession(data, 'activity');
}

export async function deleteActivitySession(id: string): Promise<void> {
  await apiRequest<void>(
    `/sessoes-atividades/${encodeURIComponent(id)}/`,
    {
      method: 'DELETE',
    }
  );
}
