import {
  AccessProfile,
  AccountStatus,
  ApiUserRole,
  OrganizerRequest,
  UserAccount,
} from '../types/auth';
import {
  ActivityEnrollment,
  AdminDashboardMetrics,
  AttendanceRecord,
  AuditLogEntry,
  BannerTheme,
  CertificateValidationResult,
  EnrollmentStatus,
  EventEnrollment,
  EventSessionItem,
  EventStatus,
  IssuedCertificate,
  PaginatedResponse,
  RegistrationHistoryItem,
  ScientificEvent,
  SubEvent,
} from '../types/events';

const BANNER_THEMES: BannerTheme[] = [
  'emerald',
  'forest',
  'teal',
  'sage',
];

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function str(record: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'string' && val.trim() !== '') {
      return val.trim();
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val);
    }
  }
  return '';
}

function optStr(record: Record<string, unknown>, ...keys: string[]): string | undefined {
  const val = str(record, ...keys);
  return val ? val : undefined;
}

function num(record: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

function bool(record: Record<string, unknown>, ...keys: string[]): boolean | undefined {
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'boolean') return val;
  }
  return undefined;
}

export function sanitizeImageUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//')) ||
    trimmed.startsWith('blob:') ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return undefined;
}

export function mapApiRoleToProfile(role?: string): AccessProfile {
  const normalized = (role || '').toLowerCase().trim();
  if (normalized === 'admin' || normalized === 'administrador') {
    return AccessProfile.ADMINISTRADOR;
  }
  if (normalized === 'organizer' || normalized === 'organizador') {
    return AccessProfile.ORGANIZADOR;
  }
  return AccessProfile.PARTICIPANTE;
}

export function mapProfileToApiRole(profile: AccessProfile): ApiUserRole {
  if (profile === AccessProfile.ADMINISTRADOR) return 'admin';
  if (profile === AccessProfile.ORGANIZADOR) return 'organizer';
  return 'participant';
}

export function mapApiUser(raw: unknown): UserAccount {
  const r = asRecord(raw);
  const roleStr = str(r, 'role', 'perfil') || 'participant';
  const apiRole: ApiUserRole =
    roleStr === 'admin' || roleStr === 'organizer' || roleStr === 'participant'
      ? roleStr
      : mapProfileToApiRole(mapApiRoleToProfile(roleStr));

  const isActive = bool(r, 'is_active', 'ativo') ?? true;
  const pendingFlag = bool(
    r,
    'has_pending_organizer_request',
    'pending_organizer_request',
    'organizer_request_pending',
    'request_organizer'
  );

  return {
    id: str(r, 'id', 'uuid'),
    nome: str(r, 'full_name', 'name', 'nome') || 'Usuário SiSA',
    email: str(r, 'email'),
    institucionalEmail: optStr(r, 'institutional_email', 'institucional_email'),
    siape: optStr(r, 'siape'),
    perfil: mapApiRoleToProfile(apiRole),
    apiRole,
    status: isActive ? AccountStatus.ATIVO : AccountStatus.INATIVO,
    solicitacaoOrganizadorPendente: pendingFlag,
    cargoDescricao: optStr(r, 'institutional_info', 'cargo_descricao'),
    biografia: optStr(r, 'biography', 'biografia', 'bio'),
    areaAtuacao: optStr(r, 'field_of_work', 'area_atuacao'),
    fotoUrl: sanitizeImageUrl(optStr(r, 'avatar', 'photo', 'photo_url', 'foto')),
    createdAt: optStr(r, 'created_at'),
  };
}

export function mapApiStatusToEventStatus(rawStatus?: string): EventStatus {
  const normalized = (rawStatus || '').toLowerCase().trim();
  if (
    normalized === 'upcoming' ||
    normalized === 'soon' ||
    normalized === 'em_breve' ||
    normalized === 'em breve' ||
    normalized === 'scheduled' ||
    normalized === 'draft'
  ) {
    return EventStatus.EM_BREVE;
  }
  if (
    normalized === 'open' ||
    normalized === 'open_for_registration' ||
    normalized === 'registration_open' ||
    normalized === 'registrations_open' ||
    normalized === 'inscricoes_abertas' ||
    normalized === 'inscrições abertas'
  ) {
    return EventStatus.INSCRICOES_ABERTAS;
  }
  if (
    normalized === 'ongoing' ||
    normalized === 'in_progress' ||
    normalized === 'active' ||
    normalized === 'em_andamento' ||
    normalized === 'em andamento'
  ) {
    return EventStatus.EM_ANDAMENTO;
  }
  if (
    normalized === 'finished' ||
    normalized === 'completed' ||
    normalized === 'ended' ||
    normalized === 'closed' ||
    normalized === 'encerrado' ||
    normalized === 'finalizado'
  ) {
    return EventStatus.ENCERRADO;
  }
  if (
    normalized === 'canceled' ||
    normalized === 'cancelled' ||
    normalized === 'cancelado'
  ) {
    return EventStatus.CANCELADO;
  }
  return EventStatus.EM_BREVE;
}

export function splitIsoDateAndTime(
  isoInput?: string,
  fallbackDate = '',
  fallbackTime = '08:00'
): { date: string; time: string } {
  if (!isoInput) return { date: fallbackDate, time: fallbackTime };
  const trimmed = isoInput.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { date: trimmed, time: fallbackTime };
  }
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (match) {
    return { date: match[1], time: match[2] };
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    const hours = String(parsed.getHours()).padStart(2, '0');
    const minutes = String(parsed.getMinutes()).padStart(2, '0');
    return { date: `${year}-${month}-${day}`, time: `${hours}:${minutes}` };
  }
  return { date: fallbackDate, time: fallbackTime };
}

export function toIsoDateTime(dateStr: string, timeStr: string): string {
  const safeDate = dateStr || new Date().toISOString().slice(0, 10);
  const safeTime = timeStr && /^\d{2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : '08:00';
  return `${safeDate}T${safeTime}:00`;
}

export function formatDateBR(isoDate?: string): string {
  if (!isoDate) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(isoDate)) return isoDate;
  const dateOnly = isoDate.slice(0, 10);
  const parts = dateOnly.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const parsed = new Date(isoDate);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('pt-BR');
  }
  return isoDate;
}

export function formatDateTimeBR(isoInput?: string): string {
  if (!isoInput) return '—';
  const parsed = new Date(isoInput);
  if (Number.isNaN(parsed.getTime())) return formatDateBR(isoInput);
  return parsed.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatEventSchedule(event: {
  dataInicio: string;
  horaInicio: string;
  dataFim: string;
  horaFim: string;
}): string {
  const startD = formatDateBR(event.dataInicio);
  const endD = formatDateBR(event.dataFim);
  if (!startD) return 'Data a definir';
  if (!endD || startD === endD) {
    return `${startD} · ${event.horaInicio} às ${event.horaFim}`;
  }
  return `${startD} à ${endD}`;
}

export function formatWorkloadFromMinutes(minutes?: number): string {
  const safeMin = Math.max(0, Math.round(minutes ?? 0));
  if (safeMin === 0) return '0h';
  const hours = Math.floor(safeMin / 60);
  const rem = safeMin % 60;
  if (hours === 0) return `${rem} min`;
  if (rem === 0) return `${hours}h`;
  return `${hours}h ${rem}min`;
}

function pickTheme(seed: string): BannerTheme {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return BANNER_THEMES[hash % BANNER_THEMES.length];
}

export function mapApiSession(
  raw: unknown,
  targetType: 'event' | 'activity' = 'event'
): EventSessionItem {
  const r = asRecord(raw);
  const startRaw = str(r, 'start_at', 'start_datetime', 'start_time', 'starts_at', 'inicio');
  const endRaw = str(r, 'end_at', 'end_datetime', 'end_time', 'ends_at', 'fim');
  const startDateFallback = str(r, 'date', 'data', 'start_date');
  const endDateFallback = str(r, 'end_date') || startDateFallback;

  const start = splitIsoDateAndTime(startRaw, startDateFallback, str(r, 'start_hour') || '08:00');
  const end = splitIsoDateAndTime(endRaw, endDateFallback, str(r, 'end_hour') || '10:00');

  const eventId = optStr(r, 'event', 'event_id');
  const activityId = optStr(r, 'subevent', 'activity', 'activity_id', 'subevent_id');

  return {
    id: str(r, 'id', 'uuid'),
    targetType: activityId ? 'activity' : targetType,
    eventId,
    activityId,
    titulo: optStr(r, 'title', 'name', 'titulo'),
    dataInicio: start.date,
    horaInicio: start.time,
    dataFim: end.date,
    horaFim: end.time,
    local: optStr(r, 'location', 'local'),
  };
}

export function mapApiSubevent(raw: unknown): SubEvent {
  const r = asRecord(raw);
  const orgObj = asRecord(r.organizer ?? r.responsible ?? r.owner);
  const titulo = str(r, 'title', 'name', 'titulo') || 'Atividade';
  const startRaw = str(r, 'start_at', 'start_datetime', 'start_date', 'starts_at', 'data_inicio');
  const endRaw = str(r, 'end_at', 'end_datetime', 'end_date', 'ends_at', 'data_fim');
  const start = splitIsoDateAndTime(startRaw, '', str(r, 'start_time') || '08:00');
  const end = splitIsoDateAndTime(endRaw, start.date, str(r, 'end_time') || '10:00');

  const regOpen = optStr(
    r,
    'registration_start',
    'registration_opens_at',
    'enrollment_start',
    'abertura_inscricoes'
  );
  const regClose = optStr(
    r,
    'registration_end',
    'registration_closes_at',
    'enrollment_end',
    'fechamento_inscricoes'
  );

  const rawSessions = Array.isArray(r.sessions) ? r.sessions : [];
  const rawStatus = optStr(r, 'status', 'calculated_status');
  const enrolledIdsRaw = Array.isArray(r.enrolled_participants)
    ? r.enrolled_participants
    : Array.isArray(r.registrations)
      ? r.registrations
      : [];

  const inscritosIds = enrolledIdsRaw
    .map((item) => {
      if (typeof item === 'string') return item;
      const rec = asRecord(item);
      return str(rec, 'participant', 'participant_id', 'user', 'user_id', 'id');
    })
    .filter(Boolean);

  const workloadMin =
    num(r, 'workload_minutes', 'carga_horaria_minutos') ??
    ((num(r, 'workload_hours', 'workload', 'carga_horaria') ?? 0) * 60 || undefined);

  return {
    id: str(r, 'id', 'uuid'),
    eventId: optStr(r, 'event', 'event_id'),
    titulo,
    descricao: str(r, 'description', 'descricao'),
    tipo: optStr(r, 'type', 'tipo', 'activity_type'),
    organizadorNome:
      str(r, 'organizer_name', 'responsible_name') ||
      str(orgObj, 'full_name', 'name') ||
      'Organizador responsável',
    dataInicio: start.date,
    horaInicio: start.time,
    dataFim: end.date,
    horaFim: end.time,
    inscricaoInicio: regOpen,
    inscricaoFim: regClose,
    local: str(r, 'location', 'local') || 'Campus Cedro',
    vagas: num(r, 'capacity', 'max_participants', 'vagas', 'slots') ?? 0,
    vagasOcupadas: num(
      r,
      'registrations_count',
      'enrolled_count',
      'confirmed_registrations_count'
    ),
    cargaHorariaMinutos: workloadMin,
    inscritosIds,
    status: mapApiStatusToEventStatus(rawStatus),
    rawStatus,
    bannerUrl: sanitizeImageUrl(optStr(r, 'banner', 'banner_url', 'image', 'cover')),
    bannerTheme: pickTheme(titulo),
    sessoes: rawSessions.map((s) => mapApiSession(s, 'activity')),
  };
}

export function mapApiEvent(raw: unknown): ScientificEvent {
  const r = asRecord(raw);
  const orgObj = asRecord(r.organizer ?? r.responsible ?? r.created_by);
  const titulo = str(r, 'title', 'name', 'titulo') || 'Evento Científico';

  const startRaw = str(r, 'start_at', 'start_datetime', 'start_date', 'starts_at', 'data_inicio');
  const endRaw = str(r, 'end_at', 'end_datetime', 'end_date', 'ends_at', 'data_fim');
  const start = splitIsoDateAndTime(startRaw, '', str(r, 'start_time') || '08:00');
  const end = splitIsoDateAndTime(endRaw, start.date, str(r, 'end_time') || '17:00');

  const regOpen = optStr(
    r,
    'registration_start',
    'registration_opens_at',
    'enrollment_start',
    'abertura_inscricoes'
  );
  const regClose = optStr(
    r,
    'registration_end',
    'registration_closes_at',
    'enrollment_end',
    'fechamento_inscricoes'
  );

  const rawSubs = Array.isArray(r.subevents)
    ? r.subevents
    : Array.isArray(r.activities)
      ? r.activities
      : [];
  const rawSessions = Array.isArray(r.sessions) ? r.sessions : [];
  const rawRegistrations = Array.isArray(r.registrations) ? r.registrations : [];

  const workloadMinutes =
    num(r, 'workload_minutes', 'carga_horaria_minutos') ??
    (num(r, 'workload_hours', 'workload', 'carga_horaria') ?? 0) * 60;

  const rawStatus = optStr(r, 'status', 'calculated_status');
  const eventType = str(r, 'type', 'event_type', 'tipo') || 'Evento Científico';

  return {
    id: str(r, 'id', 'uuid'),
    titulo,
    descricao: str(r, 'description', 'descricao'),
    tipo: eventType,
    area: str(r, 'area', 'field', 'category') || eventType,
    organizadorId:
      str(r, 'organizer_id', 'responsible_id') ||
      (typeof r.organizer === 'string' ? r.organizer : '') ||
      (typeof r.responsible === 'string' ? r.responsible : '') ||
      str(orgObj, 'id', 'uuid'),
    organizadorNome:
      str(r, 'organizer_name', 'responsible_name') ||
      str(orgObj, 'full_name', 'name', 'nome') ||
      'Organizador IFCE',
    organizadorEmail:
      str(r, 'organizer_email', 'responsible_email') ||
      str(orgObj, 'institutional_email', 'email'),
    organizadorArea:
      str(r, 'organizer_field_of_work') ||
      str(orgObj, 'field_of_work', 'institutional_info') ||
      'Servidor / Organizador IFCE Campus Cedro',
    organizadorBio:
      str(r, 'organizer_biography') ||
      str(orgObj, 'biography', 'bio') ||
      'Organizador responsável pelo evento na plataforma SiSA.',
    dataInicio: start.date,
    horaInicio: start.time,
    dataFim: end.date,
    horaFim: end.time,
    inscricaoInicio: regOpen,
    inscricaoFim: regClose,
    local: str(r, 'location', 'local') || 'IFCE Campus Cedro',
    vagas: num(r, 'capacity', 'max_participants', 'vagas', 'slots') ?? 0,
    vagasOcupadas: num(
      r,
      'registrations_count',
      'active_registrations_count',
      'confirmed_registrations_count',
      'enrolled_count'
    ),
    cargaHoraria: Math.max(0, Math.round((workloadMinutes / 60) * 10) / 10),
    cargaHorariaMinutos: Math.max(0, Math.round(workloadMinutes)),
    status: mapApiStatusToEventStatus(rawStatus),
    rawStatus,
    isDeleted: bool(r, 'is_deleted', 'deleted') ?? Boolean(optStr(r, 'deleted_at')),
    destaque: bool(r, 'is_featured', 'featured', 'destaque'),
    bannerUrl: sanitizeImageUrl(optStr(r, 'banner', 'banner_url', 'image', 'cover')),
    bannerTheme: pickTheme(titulo),
    subeventos: rawSubs.map((item) => mapApiSubevent(item)),
    sessoes: rawSessions.map((item) => mapApiSession(item, 'event')),
    inscricoes: rawRegistrations.map((item) => mapApiRegistration(item)),
    listaFrequenciaGerada: bool(r, 'attendance_generated', 'has_attendance') ?? false,
    dataGeracaoFrequencia: optStr(r, 'attendance_generated_at'),
    certificadosDisponibilizados:
      bool(r, 'certificates_issued', 'certificates_available') ?? false,
  };
}

export function mapApiActivityRegistration(raw: unknown): ActivityEnrollment {
  const r = asRecord(raw);
  const participantObj = asRecord(r.participant ?? r.user);
  const subObj = asRecord(r.subevent ?? r.activity);
  const rawStatus = (str(r, 'status') || 'active').toLowerCase();
  const isCanceled =
    rawStatus.includes('cancel') ||
    bool(r, 'is_canceled', 'canceled') === true;

  return {
    id: str(r, 'id', 'uuid'),
    registrationId: str(r, 'registration', 'registration_id'),
    activityId:
      str(r, 'subevent', 'activity', 'subevent_id', 'activity_id') ||
      str(subObj, 'id'),
    activityTitle:
      optStr(r, 'subevent_title', 'activity_title') ||
      optStr(subObj, 'title', 'name'),
    participantId:
      str(r, 'participant_id', 'user_id') ||
      (typeof r.participant === 'string' ? r.participant : '') ||
      str(participantObj, 'id'),
    participantName:
      str(r, 'participant_name', 'user_name') ||
      str(participantObj, 'full_name', 'name') ||
      'Participante',
    participantEmail:
      str(r, 'participant_email', 'user_email') ||
      str(participantObj, 'email'),
    status: isCanceled ? EnrollmentStatus.CANCELADA : EnrollmentStatus.CONFIRMADA,
    rawStatus,
    presenca: bool(r, 'present', 'is_present') ?? null,
    attendanceRecorded: bool(r, 'attendance_recorded') ?? undefined,
    createdAt: str(r, 'created_at', 'registered_at'),
  };
}

export function mapApiRegistration(raw: unknown): EventEnrollment {
  const r = asRecord(raw);
  const participantObj = asRecord(r.participant ?? r.user);
  const eventObj = asRecord(r.event);
  const rawStatus = (str(r, 'status') || 'active').toLowerCase();
  const isCanceled =
    rawStatus.includes('cancel') ||
    bool(r, 'is_canceled', 'canceled') === true;

  const rawSubs = Array.isArray(r.subevent_registrations)
    ? r.subevent_registrations
    : Array.isArray(r.activity_registrations)
      ? r.activity_registrations
      : Array.isArray(r.activities)
        ? r.activities
        : [];

  const activityRegistrations = rawSubs.map((s) => mapApiActivityRegistration(s));
  const subeventosSelecionados = activityRegistrations
    .filter((a) => a.status === EnrollmentStatus.CONFIRMADA && a.activityId)
    .map((a) => a.activityId);

  const attendanceObj = asRecord(r.attendance);
  const presentVal =
    bool(r, 'present', 'is_present') ?? bool(attendanceObj, 'present');

  return {
    id: str(r, 'id', 'uuid'),
    eventId:
      (typeof r.event === 'string' ? r.event : '') ||
      str(r, 'event_id') ||
      str(eventObj, 'id'),
    eventTitle: optStr(r, 'event_title') || optStr(eventObj, 'title', 'name'),
    participanteId:
      (typeof r.participant === 'string' ? r.participant : '') ||
      str(r, 'participant_id', 'user_id') ||
      str(participantObj, 'id'),
    participanteNome:
      str(r, 'participant_name', 'user_name') ||
      str(participantObj, 'full_name', 'name') ||
      'Participante',
    participanteEmail:
      str(r, 'participant_email', 'user_email') ||
      str(participantObj, 'email'),
    dataHoraInscricao: str(r, 'created_at', 'registered_at', 'data_inscricao'),
    status: isCanceled ? EnrollmentStatus.CANCELADA : EnrollmentStatus.CONFIRMADA,
    rawStatus,
    presenca: presentVal ?? false,
    presencaRegistrada: presentVal !== undefined || Boolean(str(attendanceObj, 'id')),
    attendanceId: optStr(r, 'attendance_id') || optStr(attendanceObj, 'id'),
    subeventosSelecionados,
    activityRegistrations,
  };
}

export function mapApiRegistrationHistory(raw: unknown): RegistrationHistoryItem {
  const r = asRecord(raw);
  const actorObj = asRecord(r.actor ?? r.changed_by ?? r.user);
  return {
    id: str(r, 'id', 'uuid') || `${Math.random()}`,
    action: str(r, 'action', 'event_type', 'status', 'new_status') || 'Atualização',
    description: optStr(r, 'description', 'details', 'reason', 'note'),
    previousStatus: optStr(r, 'previous_status', 'old_status'),
    newStatus: optStr(r, 'new_status', 'status'),
    actorName:
      optStr(r, 'actor_name', 'changed_by_name') ||
      optStr(actorObj, 'full_name', 'name'),
    createdAt: str(r, 'created_at', 'timestamp', 'changed_at'),
  };
}

export function mapApiAttendance(raw: unknown): AttendanceRecord {
  const r = asRecord(raw);
  const regObj = asRecord(r.registration ?? r.subevent_registration);
  const participantObj = asRecord(regObj.participant ?? r.participant);
  return {
    id: str(r, 'id', 'uuid'),
    registrationId:
      (typeof r.registration === 'string' ? r.registration : '') ||
      (typeof r.subevent_registration === 'string' ? r.subevent_registration : '') ||
      str(r, 'registration_id', 'subevent_registration_id') ||
      str(regObj, 'id'),
    participantId:
      optStr(r, 'participant_id') || optStr(participantObj, 'id'),
    participantName:
      optStr(r, 'participant_name') || optStr(participantObj, 'full_name', 'name'),
    participantEmail:
      optStr(r, 'participant_email') || optStr(participantObj, 'email'),
    eventId: optStr(r, 'event', 'event_id') || optStr(regObj, 'event'),
    activityId: optStr(r, 'subevent', 'activity', 'activity_id'),
    present: bool(r, 'present', 'is_present') ?? false,
    confirmed: bool(r, 'confirmar', 'confirmed') ?? true,
    recordedAt: optStr(r, 'recorded_at', 'created_at'),
  };
}

export function mapApiCertificate(raw: unknown): IssuedCertificate {
  const r = asRecord(raw);
  const workloadMinutes =
    num(r, 'workload_minutes', 'carga_horaria_minutos') ??
    (num(r, 'workload_hours', 'workload') ?? 0) * 60;

  return {
    id: str(r, 'id', 'uuid'),
    eventoId: str(r, 'event', 'event_id', 'activity_id'),
    eventoTitulo:
      str(r, 'activity_name', 'event_title', 'event_name', 'title') || 'Evento Científico',
    participanteId: str(r, 'participant', 'participant_id', 'user_id'),
    participanteNome: str(r, 'participant_name', 'user_name') || 'Participante',
    organizadorNome: str(r, 'organizer_name', 'responsible_name') || 'IFCE Campus Cedro',
    instituicao: str(r, 'institution', 'instituicao') || 'IFCE Campus Cedro',
    codigoValidacao: str(r, 'code', 'validation_code', 'codigo_validacao', 'id'),
    dataEmissao: formatDateBR(str(r, 'issued_at', 'issue_date', 'created_at')),
    dataInicio: optStr(r, 'start_date', 'start_at'),
    dataFim: optStr(r, 'end_date', 'end_at'),
    cargaHoraria: Math.max(0, Math.round((workloadMinutes / 60) * 10) / 10),
    cargaHorariaMinutos: Math.max(0, Math.round(workloadMinutes)),
    local: str(r, 'location', 'local') || 'IFCE Campus Cedro',
  };
}

export function mapApiCertificateValidation(raw: unknown): CertificateValidationResult {
  const r = asRecord(raw);
  return {
    valid: bool(r, 'valid', 'is_valid') ?? true,
    code: str(r, 'code', 'validation_code'),
    participantName: str(r, 'participant_name'),
    activityName: str(r, 'activity_name', 'event_name', 'event_title'),
    workloadMinutes: num(r, 'workload_minutes') ?? 0,
    institution: str(r, 'institution') || 'IFCE',
    startDate: optStr(r, 'start_date', 'start_at'),
    endDate: optStr(r, 'end_date', 'end_at'),
    issuedAt: optStr(r, 'issued_at', 'issue_date'),
    message: optStr(r, 'detail', 'message'),
  };
}

export function mapApiOrganizerRequest(raw: unknown): OrganizerRequest {
  const r = asRecord(raw);
  const userObj = asRecord(r.user ?? r.applicant ?? r.solicitante);
  const reviewerObj = asRecord(r.reviewed_by ?? r.analyzed_by ?? r.admin);

  return {
    id: str(r, 'id', 'uuid'),
    status: (str(r, 'status') || 'pending').toLowerCase(),
    userId:
      (typeof r.user === 'string' ? r.user : '') ||
      str(r, 'user_id', 'applicant_id') ||
      str(userObj, 'id'),
    userName:
      str(r, 'user_name', 'full_name', 'applicant_name') ||
      str(userObj, 'full_name', 'name') ||
      'Solicitante',
    userEmail:
      str(r, 'user_email', 'email', 'applicant_email') ||
      str(userObj, 'email'),
    userActive: bool(userObj, 'is_active') ?? bool(r, 'is_active') ?? true,
    siape: optStr(r, 'siape') || optStr(userObj, 'siape'),
    institutionalEmail:
      optStr(r, 'institutional_email') || optStr(userObj, 'institutional_email'),
    biography: optStr(r, 'biography') || optStr(userObj, 'biography'),
    fieldOfWork: optStr(r, 'field_of_work') || optStr(userObj, 'field_of_work'),
    institutionalInfo:
      optStr(r, 'institutional_info') || optStr(userObj, 'institutional_info'),
    justification: optStr(r, 'justification', 'reason', 'rejection_reason'),
    reviewedByName:
      optStr(r, 'reviewed_by_name', 'analyzed_by_name') ||
      optStr(reviewerObj, 'full_name', 'name'),
    reviewedAt: optStr(r, 'reviewed_at', 'analyzed_at', 'updated_at'),
    createdAt: optStr(r, 'created_at'),
  };
}

export function mapApiDashboard(raw: unknown): AdminDashboardMetrics {
  const r = asRecord(raw);
  const usersObj = asRecord(r.users ?? r.usuarios);
  const eventsObj = asRecord(r.events ?? r.eventos);
  const regObj = asRecord(r.registrations ?? r.inscricoes);
  const reqObj = asRecord(r.organizer_requests ?? r.solicitacoes_organizador);
  const certObj = asRecord(r.certificates ?? r.certificados);

  const byRole = asRecord(usersObj.by_role ?? r.users_by_role);
  const byStatus = asRecord(
    eventsObj.by_status ??
    eventsObj.por_situacao ??
    r.events_by_status
  );

  return {
    totalUsers: num(r, 'total_users') ?? num(usersObj, 'total') ?? 0,
    activeUsers: num(r, 'active_users') ?? num(usersObj, 'ativos', 'active') ?? 0,
    inactiveUsers: num(r, 'inactive_users') ?? num(usersObj, 'inativos', 'inactive') ?? 0,

    totalParticipants:
      num(r, 'total_participants', 'participants') ??
      num(usersObj, 'participants', 'participantes') ??
      num(byRole, 'participant') ??
      0,

    totalOrganizers:
      num(r, 'total_organizers', 'organizers') ??
      num(usersObj, 'organizadores', 'organizers') ??
      num(byRole, 'organizer') ??
      0,

    activeOrganizers:
      num(r, 'active_organizers') ??
      num(usersObj, 'organizadores_ativos', 'active_organizers') ??
      0,

    totalAdmins:
      num(r, 'total_admins', 'admins') ??
      num(usersObj, 'admins', 'administradores') ??
      num(byRole, 'admin') ??
      0,

    totalEvents: num(r, 'total_events') ?? num(eventsObj, 'total') ?? 0,

    ongoingEvents:
      num(r, 'ongoing_events', 'in_progress_events') ??
      num(eventsObj, 'ongoing', 'in_progress') ??
      num(byStatus, 'ongoing', 'in_progress', 'em_andamento') ??
      0,

    upcomingEvents:
      num(r, 'upcoming_events') ??
      num(eventsObj, 'upcoming') ??
      num(byStatus, 'upcoming', 'em_breve') ??
      0,

    openRegistrationEvents:
      num(r, 'open_registration_events') ??
      num(eventsObj, 'open') ??
      num(byStatus, 'open', 'registration_open', 'inscricoes_abertas') ??
      0,

    finishedEvents:
      num(r, 'finished_events') ??
      num(eventsObj, 'finished') ??
      num(byStatus, 'finished', 'encerrado', 'encerrados') ??
      0,

    canceledEvents:
      num(r, 'canceled_events') ??
      num(eventsObj, 'canceled', 'cancelled') ??
      num(byStatus, 'canceled', 'cancelled', 'cancelado', 'cancelados') ??
      0,

    totalRegistrations:
      num(r, 'total_registrations') ?? num(regObj, 'total') ?? 0,

    pendingOrganizerRequests:
      num(r, 'pending_organizer_requests') ??
      num(reqObj, 'pending', 'total') ??
      0,

    totalCertificates:
      num(r, 'total_certificates', 'issued_certificates') ??
      num(r, 'certificados_emitidos') ??
      num(certObj, 'total') ??
      0,
  };
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  user_activated: 'Usuário ativado',
  user_deactivated: 'Usuário desativado',
  user_role_changed: 'Perfil de usuário alterado',
  organizer_approved: 'Solicitação de organizador aprovada',
  organizer_rejected: 'Solicitação de organizador rejeitada',
  organizer_reassigned: 'Responsável pelo evento alterado',
  event_created: 'Evento criado',
  event_updated: 'Evento atualizado',
  event_deleted: 'Evento excluído',
  event_cancelled: 'Evento cancelado',
  subevent_created: 'Atividade criada',
  subevent_updated: 'Atividade atualizada',
  subevent_deleted: 'Atividade excluída',
  subevent_cancelled: 'Atividade cancelada',
  session_created: 'Sessão criada',
  session_updated: 'Sessão atualizada',
  session_deleted: 'Sessão excluída',
};

const AUDIT_ACTION_DESCRIPTIONS: Record<string, string> = {
  user_activated: 'A conta do usuário foi ativada.',
  user_deactivated: 'A conta do usuário foi desativada.',
  user_role_changed: 'O perfil de acesso do usuário foi alterado.',
  organizer_approved: 'Uma solicitação para atuar como organizador foi aprovada.',
  organizer_rejected: 'Uma solicitação para atuar como organizador foi rejeitada.',
  organizer_reassigned: 'O responsável pelo evento foi alterado.',
  event_created: 'Um evento foi criado.',
  event_updated: 'As informações de um evento foram atualizadas.',
  event_deleted: 'Um evento foi excluído.',
  event_cancelled: 'Um evento foi cancelado.',
  subevent_created: 'Uma atividade foi criada.',
  subevent_updated: 'As informações de uma atividade foram atualizadas.',
  subevent_deleted: 'Uma atividade foi excluída.',
  subevent_cancelled: 'Uma atividade foi cancelada.',
  session_created: 'Uma sessão foi criada.',
  session_updated: 'As informações de uma sessão foram atualizadas.',
  session_deleted: 'Uma sessão foi excluída.',
};

function translateAuditEntity(entity?: string): string | undefined {
  if (!entity) return undefined;

  const normalized = entity.split('.').pop()?.toLowerCase() || '';
  const labels: Record<string, string> = {
    user: 'Usuário',
    event: 'Evento',
    subevent: 'Atividade',
    activity: 'Atividade',
    session: 'Sessão',
    eventsession: 'Sessão',
    organizerrequest: 'Solicitação de organizador',
    auditlog: 'Registro de auditoria',
  };

  return labels[normalized] || entity;
}

function translateAuditMetadataValue(key: string, value: unknown): unknown {
  if (typeof value === 'boolean') {
    if (key === 'active' || key === 'is_active') {
      return value ? 'Ativo' : 'Inativo';
    }
    return value ? 'Sim' : 'Não';
  }

  if (typeof value !== 'string') return value;

  if (key === 'role') {
    const roles: Record<string, string> = {
      admin: 'Administrador',
      organizer: 'Organizador',
      participant: 'Participante',
    };
    return roles[value.toLowerCase()] || value;
  }

  if (key === 'deleted_at') {
    return formatDateTimeBR(value);
  }

  return value;
}

function translateAuditMetadata(raw: unknown): Record<string, unknown> {
  const metadata = asRecord(raw);
  const translated: Record<string, unknown> = {};
  const fieldLabels: Record<string, string> = {
    active: 'Situação',
    is_active: 'Situação',
    role: 'Perfil',
    organizer: 'Responsável',
    title: 'Título',
    deleted_at: 'Data de exclusão',
  };

  for (const [key, value] of Object.entries(metadata)) {
    const label = fieldLabels[key] || key;
    const nested = asRecord(value);

    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const translatedNested: Record<string, unknown> = {};
      for (const [nestedKey, nestedValue] of Object.entries(nested)) {
        const nestedLabel = fieldLabels[nestedKey] || nestedKey;
        translatedNested[nestedLabel] = translateAuditMetadataValue(
          nestedKey,
          nestedValue
        );
      }
      translated[label] = translatedNested;
    } else {
      translated[label] = translateAuditMetadataValue(key, value);
    }
  }

  return translated;
}

export function mapApiAuditLog(raw: unknown): AuditLogEntry {
  const r = asRecord(raw);
  const actorRaw = r.actor ?? r.admin ?? r.user ?? r.performed_by;
  const actorObj = asRecord(actorRaw);
  const actionRaw = str(r, 'action', 'event', 'operation', 'type');
  const entityRaw = optStr(
    r,
    'entity',
    'entity_type',
    'target_type',
    'model'
  );
  const actorId =
    optStr(r, 'actor', 'actor_id', 'user_id') || optStr(actorObj, 'id');
  const actionLabel =
    AUDIT_ACTION_LABELS[actionRaw] || actionRaw || 'Ação administrativa';

  const rawMetadata =
    r.metadata ??
    r.details_json ??
    {
      before: r.before,
      after: r.after,
    };

  return {
    id: str(r, 'id', 'uuid'),
    action: actionLabel,
    entityType: translateAuditEntity(entityRaw),
    entityId: optStr(
      r,
      'record_id',
      'entity_id',
      'target_id',
      'object_id'
    ),
    actorId,
    actorName:
      optStr(r, 'actor_name', 'admin_name', 'user_name') ||
      optStr(actorObj, 'full_name', 'name') ||
      (actorId ? 'Usuário responsável' : undefined),
    actorEmail:
      optStr(r, 'actor_email', 'admin_email') || optStr(actorObj, 'email'),
    description:
      str(r, 'description', 'details', 'message', 'summary') ||
      AUDIT_ACTION_DESCRIPTIONS[actionRaw] ||
      'Uma ação foi registrada na auditoria.',
    metadata: translateAuditMetadata(rawMetadata),
    createdAt: str(r, 'created_at', 'timestamp'),
  };
}

export function mapPaginatedResponse<T>(
  raw: unknown,
  mapper: (item: unknown) => T
): PaginatedResponse<T> {
  if (Array.isArray(raw)) {
    return {
      count: raw.length,
      next: null,
      previous: null,
      results: raw.map(mapper),
    };
  }
  const r = asRecord(raw);
  const rawResults = Array.isArray(r.results) ? r.results : [];
  return {
    count: num(r, 'count') ?? rawResults.length,
    next: optStr(r, 'next') ?? null,
    previous: optStr(r, 'previous') ?? null,
    results: rawResults.map(mapper),
  };
}
