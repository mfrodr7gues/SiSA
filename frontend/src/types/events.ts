export enum EventStatus {
  EM_BREVE = 'Em breve',
  INSCRICOES_ABERTAS = 'Inscrições abertas',
  EM_ANDAMENTO = 'Em andamento',
  ENCERRADO = 'Encerrado',
  CANCELADO = 'Cancelado',
}

export enum EnrollmentStatus {
  CONFIRMADA = 'CONFIRMADA',
  CANCELADA = 'CANCELADA',
}

export enum OrganizerView {
  INICIO = 'INICIO',
  EXPLORAR = 'EXPLORAR',
  MEUS_EVENTOS = 'MEUS_EVENTOS',
  MINHAS_INSCRICOES = 'MINHAS_INSCRICOES',
  CERTIFICADOS = 'CERTIFICADOS',
  FREQUENCIAS = 'FREQUENCIAS',
  GERENCIAR_FREQUENCIA = 'GERENCIAR_FREQUENCIA',
  MEU_PERFIL = 'MEU_PERFIL',
  CONFIGURACOES = 'CONFIGURACOES',
  CRIAR_EVENTO = 'CRIAR_EVENTO',
  EDITAR_EVENTO = 'EDITAR_EVENTO',
  DETALHES_EVENTO = 'DETALHES_EVENTO',
}

export enum AdminView {
  INICIO = 'INICIO',
  EVENTOS = 'EVENTOS',
  USUARIOS = 'USUARIOS',
  PERFIL_USUARIO = 'PERFIL_USUARIO',
  DETALHES_EVENTO = 'DETALHES_EVENTO',
  AUDITORIA = 'AUDITORIA',
  CONFIGURACOES = 'CONFIGURACOES',
}

export type BannerTheme =
  | 'eagle'
  | 'setembro-amarelo'
  | 'diversidade'
  | 'calculo'
  | 'emerald'
  | 'forest'
  | 'slate'
  | 'sage'
  | 'teal';

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface EventSessionItem {
  id: string;
  targetType: 'event' | 'activity';
  eventId?: string;
  activityId?: string;
  titulo?: string;
  dataInicio: string; // YYYY-MM-DD
  horaInicio: string; // HH:mm
  dataFim: string; // YYYY-MM-DD
  horaFim: string; // HH:mm
  local?: string;
}

export interface SubEvent {
  id: string;
  eventId?: string;
  titulo: string;
  descricao: string;
  tipo?: string;
  organizadorNome: string;
  dataInicio: string; // YYYY-MM-DD
  horaInicio: string; // HH:mm
  dataFim: string; // YYYY-MM-DD
  horaFim: string; // HH:mm
  inscricaoInicio?: string;
  inscricaoFim?: string;
  local: string;
  vagas: number;
  vagasOcupadas?: number;
  cargaHorariaMinutos?: number;
  inscritosIds: string[];
  status: EventStatus;
  rawStatus?: string;
  bannerUrl?: string;
  bannerTheme: BannerTheme;
  sessoes?: EventSessionItem[];
}

export interface RegistrationHistoryItem {
  id: string;
  action: string;
  description?: string;
  previousStatus?: string;
  newStatus?: string;
  actorName?: string;
  createdAt: string;
}

export interface ActivityEnrollment {
  id: string;
  registrationId: string;
  activityId: string;
  activityTitle?: string;
  participantId: string;
  participantName: string;
  participantEmail: string;
  status: EnrollmentStatus;
  rawStatus?: string;
  presenca?: boolean | null;
  attendanceRecorded?: boolean;
  createdAt: string;
}

export interface EventEnrollment {
  id: string;
  eventId: string;
  eventTitle?: string;
  participanteId: string;
  participanteNome: string;
  participanteEmail: string;
  dataHoraInscricao: string;
  status: EnrollmentStatus;
  rawStatus?: string;
  presenca: boolean;
  presencaRegistrada?: boolean;
  attendanceId?: string;
  subeventosSelecionados: string[];
  activityRegistrations?: ActivityEnrollment[];
}

export interface ScientificEvent {
  id: string;
  titulo: string;
  descricao: string;
  tipo: string;
  area: string;
  organizadorId: string;
  organizadorNome: string;
  organizadorEmail: string;
  organizadorArea: string;
  organizadorBio: string;
  dataInicio: string; // YYYY-MM-DD
  horaInicio: string; // HH:mm
  dataFim: string; // YYYY-MM-DD
  horaFim: string; // HH:mm
  inscricaoInicio?: string; // YYYY-MM-DDTHH:mm
  inscricaoFim?: string; // YYYY-MM-DDTHH:mm
  local: string;
  vagas: number;
  vagasOcupadas?: number;
  cargaHoraria: number; // em horas (derivado de workload_minutes quando disponível)
  cargaHorariaMinutos: number;
  status: EventStatus;
  rawStatus?: string;
  isDeleted?: boolean;
  destaque?: boolean;
  bannerUrl?: string;
  bannerTheme: BannerTheme;
  subeventos: SubEvent[];
  sessoes?: EventSessionItem[];
  inscricoes: EventEnrollment[];
  listaFrequenciaGerada: boolean;
  dataGeracaoFrequencia?: string;
  certificadosDisponibilizados: boolean;
}

export interface AttendanceRecord {
  id: string;
  registrationId: string;
  participantId?: string;
  participantName?: string;
  participantEmail?: string;
  eventId?: string;
  activityId?: string;
  present: boolean;
  confirmed: boolean;
  recordedAt?: string;
}

export interface IssuedCertificate {
  id: string;
  eventoId: string;
  eventoTitulo: string;
  participanteId: string;
  participanteNome: string;
  organizadorNome: string;
  instituicao: string;
  codigoValidacao: string;
  dataEmissao: string;
  dataInicio?: string;
  dataFim?: string;
  cargaHoraria: number; // em horas para exibição
  cargaHorariaMinutos: number;
  local: string;
}

export interface CertificateValidationResult {
  valid: boolean;
  code: string;
  participantName: string;
  activityName: string;
  workloadMinutes: number;
  institution: string;
  startDate?: string;
  endDate?: string;
  issuedAt?: string;
  message?: string;
}

export interface AdminDashboardMetrics {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  totalParticipants: number;
  totalOrganizers: number;
  activeOrganizers: number;
  totalAdmins: number;
  totalEvents: number;
  ongoingEvents: number;
  upcomingEvents: number;
  openRegistrationEvents: number;
  finishedEvents: number;
  canceledEvents: number;
  totalRegistrations: number;
  pendingOrganizerRequests: number;
  totalCertificates: number;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType?: string;
  entityId?: string;
  actorId?: string;
  actorName?: string;
  actorEmail?: string;
  description: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}
