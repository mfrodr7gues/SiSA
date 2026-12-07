
import { ApiUserRole, OrganizerRequest, UserAccount } from '../types/auth';
import {
  AdminDashboardMetrics,
  AuditLogEntry,
  PaginatedResponse,
  ScientificEvent,
} from '../types/events';
import { apiDownloadBlob, apiRequest } from './httpClient';
import {
  mapApiAuditLog,
  mapApiDashboard,
  mapApiEvent,
  mapApiOrganizerRequest,
  mapApiUser,
  mapPaginatedResponse,
} from './mappers';

export async function getDashboard(
  signal?: AbortSignal
): Promise<AdminDashboardMetrics> {
  const data = await apiRequest<unknown>('/administracao/painel/', {
    method: 'GET',
    signal,
  });
  return mapApiDashboard(data);
}

export async function listOrganizerRequests(
  params?: { page?: number; status?: string },
  signal?: AbortSignal
): Promise<PaginatedResponse<OrganizerRequest>> {
  const data = await apiRequest<unknown>('/administracao/solicitacoes-organizador/', {
    method: 'GET',
    query: {
      page: params?.page,
      status: params?.status,
    },
    signal,
  });
  return mapPaginatedResponse(data, mapApiOrganizerRequest);
}

export async function getOrganizerRequest(
  id: string,
  signal?: AbortSignal
): Promise<OrganizerRequest> {
  const data = await apiRequest<unknown>(
    `/administracao/solicitacoes-organizador/${encodeURIComponent(id)}/`,
    {
      method: 'GET',
      signal,
    }
  );
  return mapApiOrganizerRequest(data);
}

export async function approveOrganizerRequest(id: string): Promise<void> {
  await apiRequest<unknown>(
    `/administracao/solicitacoes-organizador/${encodeURIComponent(id)}/aprovar/`,
    {
      method: 'POST',
      body: {},
    }
  );
}

export async function rejectOrganizerRequest(
  id: string,
  justification?: string
): Promise<void> {
  await apiRequest<unknown>(
    `/administracao/solicitacoes-organizador/${encodeURIComponent(id)}/rejeitar/`,
    {
      method: 'POST',
      body: justification?.trim()
        ? { justification: justification.trim(), reason: justification.trim() }
        : {},
    }
  );
}

export async function listUsers(
  params?: { page?: number; search?: string; role?: string; is_active?: boolean },
  signal?: AbortSignal
): Promise<PaginatedResponse<UserAccount>> {
  const data = await apiRequest<unknown>('/administracao/usuarios/', {
    method: 'GET',
    query: {
      page: params?.page,
      search: params?.search?.trim() || undefined,
      role: params?.role || undefined,
      is_active: params?.is_active,
    },
    signal,
  });
  return mapPaginatedResponse(data, mapApiUser);
}

export async function getUser(id: string, signal?: AbortSignal): Promise<UserAccount> {
  const data = await apiRequest<unknown>(
    `/administracao/usuarios/${encodeURIComponent(id)}/`,
    {
      method: 'GET',
      signal,
    }
  );
  return mapApiUser(data);
}

export async function changeUserRole(
  id: string,
  role: ApiUserRole,
  organizerData?: {
    siape: string;
    institutional_email: string;
  }
): Promise<UserAccount> {
  const body: Record<string, unknown> = { role };

  if (role === 'organizer' && organizerData) {
    body.siape = organizerData.siape.trim();
    body.institutional_email = organizerData.institutional_email.trim().toLowerCase();
  }

  const data = await apiRequest<Record<string, unknown>>(
    `/administracao/usuarios/${encodeURIComponent(id)}/alterar-perfil/`,
    {
      method: 'POST',
      body,
    }
  );

  if (data?.user) return mapApiUser(data.user);
  if (data?.id) return mapApiUser(data);
  return getUser(id);
}

export async function activateUser(id: string): Promise<UserAccount> {
  const data = await apiRequest<Record<string, unknown>>(
    `/administracao/usuarios/${encodeURIComponent(id)}/ativar/`,
    {
      method: 'POST',
      body: {},
    }
  );
  if (data?.user) return mapApiUser(data.user);
  if (data?.id) return mapApiUser(data);
  return getUser(id);
}

export async function deactivateUser(id: string): Promise<UserAccount> {
  const data = await apiRequest<Record<string, unknown>>(
    `/administracao/usuarios/${encodeURIComponent(id)}/inativar/`,
    {
      method: 'POST',
      body: {},
    }
  );
  if (data?.user) return mapApiUser(data.user);
  if (data?.id) return mapApiUser(data);
  return getUser(id);
}

export async function revokeOrganizerRole(id: string): Promise<UserAccount> {
  const data = await apiRequest<Record<string, unknown>>(
    `/administracao/usuarios/${encodeURIComponent(id)}/revogar-perfil-organizador/`,
    {
      method: 'POST',
      body: {},
    }
  );
  if (data?.user) return mapApiUser(data.user);
  if (data?.id) return mapApiUser(data);
  return getUser(id);
}

export async function reassignEventOrganizer(
  eventId: string,
  organizerId: string
): Promise<ScientificEvent> {
  const data = await apiRequest<Record<string, unknown>>(
    `/administracao/eventos/${encodeURIComponent(eventId)}/responsavel/`,
    {
      method: 'PATCH',
      body: {
        organizer: organizerId,
        organizer_id: organizerId,
      },
    }
  );
  if (data?.event) return mapApiEvent(data.event);
  return mapApiEvent(data);
}

export async function listAuditLogs(
  params?: { page?: number; search?: string },
  signal?: AbortSignal
): Promise<PaginatedResponse<AuditLogEntry>> {
  const data = await apiRequest<unknown>('/administracao/registros-auditoria/', {
    method: 'GET',
    query: {
      page: params?.page,
      search: params?.search?.trim() || undefined,
    },
    signal,
  });
  return mapPaginatedResponse(data, mapApiAuditLog);
}

export async function getAuditLog(
  id: string,
  signal?: AbortSignal
): Promise<AuditLogEntry> {
  const data = await apiRequest<unknown>(
    `/administracao/registros-auditoria/${encodeURIComponent(id)}/`,
    {
      method: 'GET',
      signal,
    }
  );
  return mapApiAuditLog(data);
}

export async function downloadEventsReportPdf(params?: {
  status?: string;
  type?: string;
}): Promise<{ blob: Blob; filename: string }> {
  return apiDownloadBlob('/administracao/relatorios/eventos/', {
    method: 'GET',
    query: {
      status: params?.status,
      type: params?.type,
    },
    fallbackFilename: 'relatorio-eventos-sisa.pdf',
  });
}

export async function downloadEventDetailReportPdf(
  eventId: string
): Promise<{ blob: Blob; filename: string }> {
  return apiDownloadBlob(
    `/administracao/relatorios/eventos/${encodeURIComponent(eventId)}/`,
    {
      method: 'GET',
      fallbackFilename: `relatorio-evento-${eventId}.pdf`,
    }
  );
}

export async function downloadParticipantsReportPdf(params?: {
  role?: string;
  is_active?: boolean;
}): Promise<{ blob: Blob; filename: string }> {
  return apiDownloadBlob('/administracao/relatorios/participantes/', {
    method: 'GET',
    query: {
      role: params?.role,
      is_active: params?.is_active,
    },
    fallbackFilename: 'relatorio-participantes-sisa.pdf',
  });
}
