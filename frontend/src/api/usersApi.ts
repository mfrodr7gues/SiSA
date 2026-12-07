import { UpdateProfilePayload, UserAccount } from '../types/auth';
import { apiRequest } from './httpClient';
import { mapApiUser } from './mappers';

export async function getMyProfile(signal?: AbortSignal): Promise<UserAccount> {
  const data = await apiRequest<unknown>('/usuarios/meu-perfil/', {
    method: 'GET',
    signal,
  });
  return mapApiUser(data);
}

function buildEditableProfilePayload(payload: UpdateProfilePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {};

  if (payload.full_name !== undefined) {
    body.full_name = payload.full_name.trim();
  }

  if (payload.biography !== undefined) {
    body.biography = payload.biography.trim();
  }

  if (payload.field_of_work !== undefined) {
    body.field_of_work = payload.field_of_work.trim();
  }

  if (payload.institutional_info !== undefined) {
    body.institutional_info = payload.institutional_info.trim();
  }

  if (payload.siape !== undefined) {
    body.siape = payload.siape?.trim() || null;
  }

  if (payload.institutional_email !== undefined) {
    body.institutional_email = payload.institutional_email.trim().toLowerCase();
  }

  return body;
}

export async function updateMyProfile(payload: UpdateProfilePayload): Promise<UserAccount> {
  const data = await apiRequest<unknown>('/usuarios/meu-perfil/', {
    method: 'PUT',
    body: buildEditableProfilePayload(payload),
  });
  return mapApiUser(data);
}

export async function patchMyProfile(payload: UpdateProfilePayload): Promise<UserAccount> {
  const data = await apiRequest<unknown>('/usuarios/meu-perfil/', {
    method: 'PATCH',
    body: buildEditableProfilePayload(payload),
  });
  return mapApiUser(data);
}

export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ message?: string }> {
  const data = await apiRequest<Record<string, unknown>>('/usuarios/alterar-senha/', {
    method: 'POST',
    body: {
      current_password: currentPassword,
      new_password: newPassword,
    },
  });
  return {
    message:
      typeof data?.detail === 'string'
        ? data.detail
        : typeof data?.message === 'string'
          ? data.message
          : undefined,
  };
}

export async function requestEmailChange(
  newEmail: string,
  currentPassword: string
): Promise<{ message?: string }> {
  const data = await apiRequest<Record<string, unknown>>('/usuarios/alterar-email/', {
    method: 'POST',
    body: {
      new_email: newEmail.trim(),
      current_password: currentPassword,
    },
  });
  return {
    message:
      typeof data?.detail === 'string'
        ? data.detail
        : typeof data?.message === 'string'
          ? data.message
          : undefined,
  };
}

export async function confirmEmailChange(code: string): Promise<UserAccount> {
  const data = await apiRequest<Record<string, unknown>>('/usuarios/confirmar-email/', {
    method: 'POST',
    body: {
      code: code.trim(),
    },
  });
  if (data?.user) {
    return mapApiUser(data.user);
  }
  if (data?.id) {
    return mapApiUser(data);
  }
  return getMyProfile();
}
