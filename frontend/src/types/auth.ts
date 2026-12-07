export enum AccessProfile {
  PARTICIPANTE = 'PARTICIPANTE',
  ORGANIZADOR = 'ORGANIZADOR',
  ADMINISTRADOR = 'ADMINISTRADOR',
}

export type ApiUserRole = 'participant' | 'organizer' | 'admin';

export enum AuthView {
  LOGIN = 'LOGIN',
  RECOVERY = 'RECOVERY',
  REGISTER = 'REGISTER',
  AUTHENTICATED = 'AUTHENTICATED',
}

export enum RecoveryStep {
  EMAIL = 1,
  CODE = 2,
  NEW_PASSWORD = 3,
  SUCCESS = 4,
}

export enum RegisterStep {
  ACCOUNT_DATA = 1,
  INSTITUTIONAL_BOND = 2,
  ORGANIZER_REQUEST = 3,
  SUCCESS = 4,
}

export enum AccountStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
}

export interface UserAccount {
  id: string;
  nome: string;
  email: string;
  institucionalEmail?: string;
  siape?: string;
  perfil: AccessProfile;
  apiRole: ApiUserRole;
  status: AccountStatus;
  solicitacaoOrganizadorPendente?: boolean;
  cargoDescricao?: string;
  biografia?: string;
  areaAtuacao?: string;
  fotoUrl?: string;
  createdAt?: string;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface LoginCredentials {
  identifier: string;
  password: string;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  request_organizer: boolean;
  siape?: string;
  institutional_email?: string;
}

export interface UpdateProfilePayload {
  full_name?: string;
  biography?: string;
  field_of_work?: string;
  institutional_info?: string;
  siape?: string | null;
  institutional_email?: string;
}

export type OrganizerRequestStatus = 'pending' | 'approved' | 'rejected' | string;

export interface OrganizerRequest {
  id: string;
  status: OrganizerRequestStatus;
  userId: string;
  userName: string;
  userEmail: string;
  userActive: boolean;
  siape?: string;
  institutionalEmail?: string;
  biography?: string;
  fieldOfWork?: string;
  institutionalInfo?: string;
  justification?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt?: string;
}
