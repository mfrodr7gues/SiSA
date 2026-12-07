import { LoginCredentials, RegisterPayload, UserAccount } from '../types/auth';
import { apiRequest, refreshAccessToken } from './httpClient';
import { mapApiUser } from './mappers';
import { clearAuthTokens, getRefreshToken, setAuthTokens } from './tokenStorage';

interface LoginApiResponse {
  access: string;
  refresh: string;
  user?: unknown;
}

export async function login(
  credentials: LoginCredentials
): Promise<{ access: string; refresh: string; user: UserAccount }> {
  const data = await apiRequest<LoginApiResponse>('/contas/login/', {
    method: 'POST',
    auth: false,
    skipAuthRefresh: true,
    body: {
      identifier: credentials.identifier.trim(),
      password: credentials.password,
    },
  });

  if (!data?.access || !data?.refresh) {
    throw new Error('Resposta de autenticação incompleta recebida do servidor.');
  }

  setAuthTokens({ access: data.access, refresh: data.refresh });

  if (data.user) {
    return {
      access: data.access,
      refresh: data.refresh,
      user: mapApiUser(data.user),
    };
  }

  const profileRaw = await apiRequest<unknown>('/usuarios/meu-perfil/', {
    method: 'GET',
  });
  return {
    access: data.access,
    refresh: data.refresh,
    user: mapApiUser(profileRaw),
  };
}

export async function refreshSessionToken(): Promise<string | null> {
  return refreshAccessToken();
}

export async function logout(): Promise<void> {
  const refresh = getRefreshToken();
  try {
    if (refresh) {
      await apiRequest<void>('/contas/logout/', {
        method: 'POST',
        auth: true,
        skipAuthRefresh: true,
        body: { refresh },
      });
    }
  } finally {
    clearAuthTokens();
  }
}

export async function register(
  payload: RegisterPayload
): Promise<{ user?: UserAccount; message?: string }> {
  const body: Record<string, unknown> = {
    full_name: payload.full_name.trim(),
    email: payload.email.trim(),
    password: payload.password,
    request_organizer: Boolean(payload.request_organizer),
  };

  if (payload.siape && payload.siape.trim()) {
    body.siape = payload.siape.trim();
  }
  if (payload.institutional_email && payload.institutional_email.trim()) {
    body.institutional_email = payload.institutional_email.trim();
  }

  const data = await apiRequest<Record<string, unknown>>('/contas/cadastro/', {
    method: 'POST',
    auth: false,
    skipAuthRefresh: true,
    body,
  });

  return {
    user: data?.user ? mapApiUser(data.user) : data?.id ? mapApiUser(data) : undefined,
    message:
      typeof data?.detail === 'string'
        ? data.detail
        : typeof data?.message === 'string'
          ? data.message
          : undefined,
  };
}

export async function requestPasswordRecovery(
  email: string
): Promise<{ message?: string }> {
  const data = await apiRequest<Record<string, unknown>>('/contas/recuperacao-senha/', {
    method: 'POST',
    auth: false,
    skipAuthRefresh: true,
    body: { email: email.trim() },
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

export async function verifyRecoveryCode(
  email: string,
  code: string
): Promise<{ valid: boolean; message?: string }> {
  const data = await apiRequest<Record<string, unknown>>('/contas/verificar-codigo/', {
    method: 'POST',
    auth: false,
    skipAuthRefresh: true,
    body: {
      email: email.trim(),
      code: code.trim(),
    },
  });
  return {
    valid: typeof data?.valid === 'boolean' ? data.valid : true,
    message:
      typeof data?.detail === 'string'
        ? data.detail
        : typeof data?.message === 'string'
          ? data.message
          : undefined,
  };
}

export async function resetPassword(
  email: string,
  code: string,
  newPassword: string
): Promise<{ message?: string }> {
  const data = await apiRequest<Record<string, unknown>>('/contas/redefinir-senha/', {
    method: 'POST',
    auth: false,
    skipAuthRefresh: true,
    body: {
      email: email.trim(),
      code: code.trim(),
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
