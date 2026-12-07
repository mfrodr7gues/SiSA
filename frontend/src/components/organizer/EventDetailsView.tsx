import React, { useState } from 'react';
import {
  AlertCircleIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardIcon,
  ClockIcon,
  CloseIcon,
  EditIcon,
  MapPinIcon,
  PlusCircleIcon,
  RefreshIcon,
  SpinnerIcon,
  TrashIcon,
  UsersIcon,
} from '../NativeIcons';
import {
  EnrollmentStatus,
  EventEnrollment,
  EventSessionItem,
  EventStatus,
  ScientificEvent,
  SubEvent,
} from '../../types/events';
import { AccessProfile, UserAccount } from '../../types/auth';
import {
  formatDateTimeBR,
  formatEventSchedule,
  formatWorkloadFromMinutes,
  toIsoDateTime,
} from '../../api/mappers';
import { EventCoverArt, OrganizerAvatar, StatusLabel } from './EventCoverArt';
import { SubEventGridCard } from './EventCard';
import { ConfirmModal } from './ConfirmModal';

interface SessionMutationPayload {
  title?: string;
  start_at: string;
  end_at: string;
  location?: string;
}

interface EventDetailsViewProps {
  event: ScientificEvent;
  currentUser: UserAccount;
  myRegistration?: EventEnrollment | null;
  isLoadingDetails?: boolean;
  isMutating?: boolean;
  onBack: () => void;
  onOpenOrganizerProfile: (event: ScientificEvent) => void;
  onEditEvent: (event: ScientificEvent) => void;
  onCancelEvent: (eventId: string) => Promise<void> | void;
  onDeleteEvent?: (eventId: string) => Promise<void> | void;
  onOpenAttendance: (event: ScientificEvent) => void;
  onEnroll: (eventId: string, selectedSubEventIds: string[]) => Promise<void> | void;
  onCancelEnrollment: (eventId: string) => Promise<void> | void;
  onReactivateEnrollment?: (registrationId: string) => Promise<void> | void;
  onToggleSubEventEnrollment: (eventId: string, subEventId: string) => Promise<void> | void;
  onAddSubEvent: (
    eventId: string,
    subEvent: Omit<SubEvent, 'id' | 'inscritosIds' | 'bannerTheme'>
  ) => Promise<void> | void;
  onUpdateSubEvent: (
    eventId: string,
    subEventId: string,
    updates: Partial<SubEvent>
  ) => Promise<void> | void;
  onCancelSubEvent?: (eventId: string, subEventId: string) => Promise<void> | void;
  onDeleteSubEvent: (eventId: string, subEventId: string) => Promise<void> | void;
  onAddSession?: (
    targetType: 'event' | 'activity',
    targetId: string,
    payload: SessionMutationPayload
  ) => Promise<void> | void;
  onUpdateSession?: (
    targetType: 'event' | 'activity',
    sessionId: string,
    payload: SessionMutationPayload
  ) => Promise<void> | void;
  onDeleteSession?: (
    targetType: 'event' | 'activity',
    sessionId: string,
    parentId: string
  ) => Promise<void> | void;
}

export const EventDetailsView: React.FC<EventDetailsViewProps> = ({
  event,
  currentUser,
  myRegistration = null,
  isLoadingDetails = false,
  isMutating = false,
  onBack,
  onOpenOrganizerProfile,
  onEditEvent,
  onCancelEvent,
  onDeleteEvent,
  onOpenAttendance,
  onEnroll,
  onCancelEnrollment,
  onReactivateEnrollment,
  onToggleSubEventEnrollment,
  onAddSubEvent,
  onUpdateSubEvent,
  onCancelSubEvent,
  onDeleteSubEvent,
  onAddSession,
  onUpdateSession,
  onDeleteSession,
}) => {
  const isOwner = event.organizadorId === currentUser.id;
  const canManage = isOwner || currentUser.perfil === AccessProfile.ADMINISTRADOR;

  const inlineActiveEnrollments = event.inscricoes.filter(
    (i) => i.status === EnrollmentStatus.CONFIRMADA
  );
  const activeCount = event.vagasOcupadas ?? inlineActiveEnrollments.length;
  const isFull = event.vagas > 0 && activeCount >= event.vagas;

  const resolvedMyEnrollment =
    myRegistration ??
    event.inscricoes.find((i) => i.participanteId === currentUser.id) ??
    null;

  const isEnrolledActive =
    resolvedMyEnrollment?.status === EnrollmentStatus.CONFIRMADA;
  const isEnrolledCanceled =
    resolvedMyEnrollment?.status === EnrollmentStatus.CANCELADA;

  const canEnrollStatus =
    event.status === EventStatus.EM_BREVE ||
    event.status === EventStatus.INSCRICOES_ABERTAS;

  const canCancelByRN012 =
    event.status === EventStatus.EM_BREVE ||
    event.status === EventStatus.INSCRICOES_ABERTAS;

  const [cancelEventConfirmOpen, setCancelEventConfirmOpen] = useState<boolean>(false);
  const [deleteEventConfirmOpen, setDeleteEventConfirmOpen] = useState<boolean>(false);
  const [cancelEnrollConfirmOpen, setCancelEnrollConfirmOpen] = useState<boolean>(false);
  const [enrollSimpleConfirmOpen, setEnrollSimpleConfirmOpen] = useState<boolean>(false);
  const [enrollSubModalOpen, setEnrollSubModalOpen] = useState<boolean>(false);
  const [selectedSubsForEnroll, setSelectedSubsForEnroll] = useState<string[]>([]);
  const [activeSubEventId, setActiveSubEventId] = useState<string | null>(null);
  const [showAllActivities, setShowAllActivities] = useState<boolean>(false);

  const activeSubEventModal = activeSubEventId
    ? event.subeventos.find((s) => s.id === activeSubEventId) ?? null
    : null;

  // Modal criar/editar atividade
  const [subFormOpen, setSubFormOpen] = useState<boolean>(false);
  const [editingSub, setEditingSub] = useState<SubEvent | null>(null);
  const [subTitulo, setSubTitulo] = useState<string>('');
  const [subTipo, setSubTipo] = useState<string>('Minicurso');
  const [subDataInicio, setSubDataInicio] = useState<string>(event.dataInicio);
  const [subHoraInicio, setSubHoraInicio] = useState<string>('08:00');
  const [subDataFim, setSubDataFim] = useState<string>(event.dataInicio);
  const [subHoraFim, setSubHoraFim] = useState<string>('10:00');
  const [subLocal, setSubLocal] = useState<string>(event.local);
  const [subVagas, setSubVagas] = useState<string>('30');
  const [subDescricao, setSubDescricao] = useState<string>('');
  const [subFormError, setSubFormError] = useState<string | null>(null);

  // Modal criar/editar sessão (evento ou atividade)
  const [sessionModalState, setSessionModalState] = useState<{
    open: boolean;
    targetType: 'event' | 'activity';
    targetId: string;
    editingSession: EventSessionItem | null;
  }>({
    open: false,
    targetType: 'event',
    targetId: event.id,
    editingSession: null,
  });
  const [sessTitle, setSessTitle] = useState<string>('');
  const [sessStartDate, setSessStartDate] = useState<string>(event.dataInicio);
  const [sessStartTime, setSessStartTime] = useState<string>('08:00');
  const [sessEndDate, setSessEndDate] = useState<string>(event.dataInicio);
  const [sessEndTime, setSessEndTime] = useState<string>('10:00');
  const [sessLocation, setSessLocation] = useState<string>(event.local);
  const [sessError, setSessError] = useState<string | null>(null);

  const openCreateSubModal = () => {
    setEditingSub(null);
    setSubTitulo('');
    setSubTipo('Minicurso');
    setSubDataInicio(event.dataInicio);
    setSubHoraInicio('08:00');
    setSubDataFim(event.dataFim || event.dataInicio);
    setSubHoraFim('10:00');
    setSubLocal(event.local);
    setSubVagas('30');
    setSubDescricao('');
    setSubFormError(null);
    setSubFormOpen(true);
  };

  const openEditSubModal = (sub: SubEvent) => {
    setActiveSubEventId(null);
    setEditingSub(sub);
    setSubTitulo(sub.titulo);
    setSubTipo(sub.tipo || 'Minicurso');
    setSubDataInicio(sub.dataInicio);
    setSubHoraInicio(sub.horaInicio);
    setSubDataFim(sub.dataFim);
    setSubHoraFim(sub.horaFim);
    setSubLocal(sub.local);
    setSubVagas(String(sub.vagas));
    setSubDescricao(sub.descricao);
    setSubFormError(null);
    setSubFormOpen(true);
  };

  const handleSaveSubForm = async (e: React.FormEvent) => {
    e.preventDefault();

    if (subTitulo.trim().length < 3) {
      setSubFormError('Informe o título da atividade (mínimo 3 caracteres).');
      return;
    }

    if (
      toIsoDateTime(subDataFim, subHoraFim) <=
      toIsoDateTime(subDataInicio, subHoraInicio)
    ) {
      setSubFormError('A data e horário de término devem ser posteriores ao início.');
      return;
    }

    const parsedVagas = Number(subVagas);
    if (!Number.isFinite(parsedVagas) || parsedVagas < 1) {
      setSubFormError('Informe uma quantidade válida de vagas.');
      return;
    }

    if (subDescricao.trim().length < 5) {
      setSubFormError('Informe uma descrição para a atividade.');
      return;
    }

    setSubFormError(null);

    if (editingSub) {
      await onUpdateSubEvent(event.id, editingSub.id, {
        titulo: subTitulo.trim(),
        tipo: subTipo.trim() || 'Atividade',
        descricao: subDescricao.trim(),
        dataInicio: subDataInicio,
        horaInicio: subHoraInicio,
        dataFim: subDataFim,
        horaFim: subHoraFim,
        local: subLocal.trim(),
        vagas: Math.round(parsedVagas),
      });
    } else {
      await onAddSubEvent(event.id, {
        eventId: event.id,
        titulo: subTitulo.trim(),
        tipo: subTipo.trim() || 'Atividade',
        descricao: subDescricao.trim(),
        organizadorNome: currentUser.nome,
        dataInicio: subDataInicio,
        horaInicio: subHoraInicio,
        dataFim: subDataFim,
        horaFim: subHoraFim,
        local: subLocal.trim(),
        vagas: Math.round(parsedVagas),
        status: EventStatus.EM_BREVE,
      });
    }

    setSubFormOpen(false);
  };

  const openSessionModal = (
    targetType: 'event' | 'activity',
    targetId: string,
    defaultStartDate: string,
    defaultLocation: string,
    editingSession: EventSessionItem | null = null
  ) => {
    setSessionModalState({
      open: true,
      targetType,
      targetId,
      editingSession,
    });
    setSessTitle(editingSession?.titulo || '');
    setSessStartDate(editingSession?.dataInicio || defaultStartDate || event.dataInicio);
    setSessStartTime(editingSession?.horaInicio || '08:00');
    setSessEndDate(editingSession?.dataFim || defaultStartDate || event.dataInicio);
    setSessEndTime(editingSession?.horaFim || '10:00');
    setSessLocation(editingSession?.local || defaultLocation || event.local);
    setSessError(null);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const startIso = toIsoDateTime(sessStartDate, sessStartTime);
    const endIso = toIsoDateTime(sessEndDate, sessEndTime);
    if (endIso <= startIso) {
      setSessError('O término da sessão deve ser posterior ao início.');
      return;
    }

    const payload: SessionMutationPayload = {
      title: sessTitle.trim() || undefined,
      start_at: startIso,
      end_at: endIso,
      location: sessLocation.trim() || undefined,
    };

    if (sessionModalState.editingSession && onUpdateSession) {
      await onUpdateSession(
        sessionModalState.targetType,
        sessionModalState.editingSession.id,
        payload
      );
    } else if (onAddSession) {
      await onAddSession(
        sessionModalState.targetType,
        sessionModalState.targetId,
        payload
      );
    }

    setSessionModalState((prev) => ({ ...prev, open: false, editingSession: null }));
  };

  const handleClickEnroll = () => {
    if (event.subeventos.length > 0) {
      setSelectedSubsForEnroll(event.subeventos.map((s) => s.id));
      setEnrollSubModalOpen(true);
    } else {
      setEnrollSimpleConfirmOpen(true);
    }
  };

  const visibleActivities = showAllActivities
    ? event.subeventos
    : event.subeventos.slice(0, 3);

  const eventSessions = event.sessoes ?? [];

  return (
    <div className="max-w-5xl space-y-5 pb-8">
      <div className="relative pt-3">
        <button
          type="button"
          onClick={onBack}
          className="absolute top-0 left-0 z-30 h-9 px-4 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold inline-flex items-center gap-1 shadow-md transition-colors"
        >
          <ChevronLeftIcon className="w-4 h-4" />
          <span>Voltar</span>
        </button>

        <EventCoverArt
          title={event.titulo}
          area={event.tipo || event.area}
          bannerUrl={event.bannerUrl}
          theme={event.bannerTheme}
          status={event.status}
          isSoldOut={isFull}
          className="h-52 sm:h-64 rounded-2xl border border-neutral-200 shadow-sm"
          size="lg"
        />
      </div>

      {isLoadingDetails && (
        <div className="rounded-xl border border-[#0E6935]/25 bg-[#F4F8F5] px-4 py-2.5 text-xs font-medium text-[#08542A] inline-flex items-center gap-2">
          <SpinnerIcon className="w-4 h-4" />
          <span>Atualizando detalhes, atividades e sessões do evento...</span>
        </div>
      )}

      <section className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#08542A] tracking-tight leading-tight">
              {event.titulo}
            </h1>
            <p className="text-xs font-semibold text-neutral-600">
              {event.tipo ? `${event.tipo} · ` : ''}
              Carga horária: {formatWorkloadFromMinutes(event.cargaHorariaMinutos)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canManage && (
              <>
                {event.status !== EventStatus.CANCELADO &&
                  event.status !== EventStatus.ENCERRADO && (
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={() => setCancelEventConfirmOpen(true)}
                      className="h-9 px-3.5 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                    >
                      <CloseIcon className="w-4 h-4" />
                      <span>Cancelar evento</span>
                    </button>
                  )}
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => onEditEvent(event)}
                  className="h-9 px-3.5 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                >
                  <EditIcon className="w-4 h-4" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => onOpenAttendance(event)}
                  className="h-9 px-3.5 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                >
                  <ClipboardIcon className="w-4 h-4" />
                  <span>Frequência</span>
                </button>
                {onDeleteEvent && (
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => setDeleteEventConfirmOpen(true)}
                    title="Excluir evento (remoção lógica)"
                    className="h-9 px-3.5 rounded-xl border border-[#9E0B0F]/60 bg-white hover:bg-red-50 disabled:opacity-60 text-[#9E0B0F] text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <TrashIcon className="w-4 h-4" />
                    <span>Excluir</span>
                  </button>
                )}
              </>
            )}

            {!isOwner && (
              <>
                {isEnrolledActive ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="h-9 px-4 rounded-xl bg-[#DCFCE7] border border-[#0E6935]/30 text-xs sm:text-sm font-semibold text-[#08542A] inline-flex items-center gap-1.5 whitespace-nowrap">
                      <CheckCircleIcon className="w-4 h-4" />
                      Inscrito
                    </span>
                    <button
                      type="button"
                      disabled={!canCancelByRN012 || isMutating}
                      onClick={() => setCancelEnrollConfirmOpen(true)}
                      title={
                        canCancelByRN012
                          ? 'Cancelar inscrição (RF027)'
                          : 'Cancelamento indisponível após o início do evento (RN012)'
                      }
                      className={`h-9 px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                        canCancelByRN012
                          ? 'bg-[#9E0B0F] hover:bg-[#7F080B] text-white shadow-xs'
                          : 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                      }`}
                    >
                      Cancelar inscrição
                    </button>
                  </div>
                ) : isEnrolledCanceled && resolvedMyEnrollment ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="h-9 px-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-[#9E0B0F] inline-flex items-center">
                      Inscrição cancelada
                    </span>
                    {onReactivateEnrollment && (
                      <button
                        type="button"
                        disabled={!canEnrollStatus || isFull || isMutating}
                        onClick={() => onReactivateEnrollment(resolvedMyEnrollment.id)}
                        className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:bg-neutral-300 disabled:text-neutral-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                      >
                        <RefreshIcon className="w-3.5 h-3.5" />
                        <span>Reativar inscrição</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canEnrollStatus || isFull || isMutating}
                    onClick={handleClickEnroll}
                    className="h-10 px-6 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:bg-neutral-300 disabled:text-neutral-600 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shadow-xs"
                  >
                    {isFull
                      ? 'Esgotado'
                      : canEnrollStatus
                        ? 'Inscreva-se'
                        : event.status}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenOrganizerProfile(event)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-800 hover:text-[#08542A] hover:underline"
          >
            <OrganizerAvatar name={event.organizadorNome} size="sm" />
            <span>{event.organizadorNome}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs sm:text-sm text-neutral-700">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <CalendarIcon className="w-4 h-4 text-[#08542A] shrink-0" />
            {formatEventSchedule(event)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPinIcon className="w-4 h-4 text-[#08542A] shrink-0" />
            {event.local}
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <UsersIcon className="w-4 h-4 text-[#08542A] shrink-0" />
            {activeCount}/{event.vagas} vagas
          </span>
          {(event.inscricaoInicio || event.inscricaoFim) && (
            <span className="inline-flex items-center gap-1.5 text-xs text-neutral-600 tabular-nums">
              <ClockIcon className="w-3.5 h-3.5 text-[#08542A] shrink-0" />
              Inscrições: {formatDateTimeBR(event.inscricaoInicio)} até{' '}
              {formatDateTimeBR(event.inscricaoFim)}
            </span>
          )}
        </div>

        <p className="text-sm sm:text-[15px] text-neutral-700 leading-relaxed pt-1">
          {event.descricao}
        </p>
      </section>

      <hr className="border-[#0E6935]/45" />

      {/* Seção Sessões do Evento */}
      {(eventSessions.length > 0 || canManage) && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#08542A]">Sessões do evento</h2>
              <p className="text-xs text-neutral-600">
                Encontros e horários programados para este evento.
              </p>
            </div>
            {canManage && onAddSession && (
              <button
                type="button"
                disabled={isMutating}
                onClick={() =>
                  openSessionModal('event', event.id, event.dataInicio, event.local)
                }
                className="h-8 px-3.5 rounded-xl border border-[#0E6935]/55 bg-white hover:bg-[#ECFDF3] text-[#08542A] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <PlusCircleIcon className="w-3.5 h-3.5" />
                <span>Adicionar sessão</span>
              </button>
            )}
          </div>

          {eventSessions.length === 0 ? (
            <p className="text-xs text-neutral-500">
              Nenhuma sessão específica cadastrada para o evento principal.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {eventSessions.map((sess, idx) => (
                <div
                  key={sess.id}
                  className="rounded-xl bg-white border border-neutral-200 p-3.5 flex items-start justify-between gap-3 shadow-2xs"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-bold text-[#08542A] truncate">
                      {sess.titulo || `Sessão ${idx + 1}`}
                    </p>
                    <p className="text-xs text-neutral-700 tabular-nums">
                      {formatEventSchedule(sess)}
                    </p>
                    {sess.local && (
                      <p className="text-xs text-neutral-500 truncate">{sess.local}</p>
                    )}
                  </div>
                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      {onUpdateSession && (
                        <button
                          type="button"
                          onClick={() =>
                            openSessionModal(
                              'event',
                              event.id,
                              sess.dataInicio,
                              sess.local || event.local,
                              sess
                            )
                          }
                          aria-label="Editar sessão"
                          className="p-1.5 rounded-lg text-[#08542A] hover:bg-[#ECFDF3]"
                        >
                          <EditIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDeleteSession && (
                        <button
                          type="button"
                          onClick={() => onDeleteSession('event', sess.id, event.id)}
                          aria-label="Remover sessão"
                          className="p-1.5 rounded-lg text-[#9E0B0F] hover:bg-red-50"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Seção Atividades */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#08542A]">Atividades</h2>
            {event.subeventos.length > 0 && (
              <p className="text-xs sm:text-sm text-neutral-600 mt-0.5">
                Inscreva-se no evento ou escolha atividades específicas da programação.
              </p>
            )}
          </div>

          <div className="flex items-center gap-3">
            {canManage && (
              <button
                type="button"
                disabled={isMutating}
                onClick={openCreateSubModal}
                className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
              >
                <PlusCircleIcon className="w-4 h-4" />
                <span>Adicionar atividade</span>
              </button>
            )}
            {event.subeventos.length > 3 && (
              <button
                type="button"
                onClick={() => setShowAllActivities((prev) => !prev)}
                className="inline-flex items-center gap-1 text-sm font-semibold text-[#08542A] hover:underline whitespace-nowrap"
              >
                <span>{showAllActivities ? 'Mostrar menos' : 'Ver mais'}</span>
                <ChevronRightIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {event.subeventos.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-neutral-700">
              Este evento não possui atividades cadastradas...
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleActivities.map((sub) => (
              <SubEventGridCard
                key={sub.id}
                subEvent={sub}
                isEnrolled={
                  isEnrolledActive &&
                  (resolvedMyEnrollment?.subeventosSelecionados.includes(sub.id) ?? false)
                }
                canManage={canManage}
                onSelect={(selected) => setActiveSubEventId(selected.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Modal: Detalhes / Gestão de Atividade */}
      {activeSubEventModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveSubEventId(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-neutral-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between bg-[#044C23] text-white">
              <div className="min-w-0 pr-2">
                <h3 className="text-base font-bold truncate">
                  {activeSubEventModal.titulo}
                </h3>
                <p className="text-[11px] text-white/80">
                  {activeSubEventModal.tipo
                    ? `${activeSubEventModal.tipo} · `
                    : ''}
                  {formatWorkloadFromMinutes(
                    activeSubEventModal.cargaHorariaMinutos ?? 0
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubEventId(null)}
                aria-label="Fechar detalhes da atividade"
                className="p-1.5 rounded-lg text-white/80 hover:bg-white/15 hover:text-white"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-sm max-h-[65vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs text-neutral-700">
                  <OrganizerAvatar
                    name={activeSubEventModal.organizadorNome}
                    size="xs"
                  />
                  <strong className="text-neutral-900">
                    {activeSubEventModal.organizadorNome}
                  </strong>
                </span>
                <StatusLabel
                  status={activeSubEventModal.status}
                  isSoldOut={
                    (activeSubEventModal.vagasOcupadas ??
                      activeSubEventModal.inscritosIds.length) >=
                    activeSubEventModal.vagas
                  }
                />
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-neutral-700">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <CalendarIcon className="w-3.5 h-3.5 text-[#08542A]" />
                  {formatEventSchedule(activeSubEventModal)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPinIcon className="w-3.5 h-3.5 text-[#08542A]" />
                  {activeSubEventModal.local}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <UsersIcon className="w-3.5 h-3.5 text-[#08542A]" />
                  {activeSubEventModal.vagasOcupadas ??
                    activeSubEventModal.inscritosIds.length}
                  /{activeSubEventModal.vagas} vagas
                </span>
              </div>

              <p className="text-sm text-neutral-700 leading-relaxed">
                {activeSubEventModal.descricao}
              </p>

              {/* Sessões da atividade */}
              {((activeSubEventModal.sessoes?.length ?? 0) > 0 || canManage) && (
                <div className="pt-2 border-t border-neutral-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#08542A] uppercase tracking-wider">
                      Sessões da atividade
                    </h4>
                    {canManage && onAddSession && (
                      <button
                        type="button"
                        onClick={() =>
                          openSessionModal(
                            'activity',
                            activeSubEventModal.id,
                            activeSubEventModal.dataInicio,
                            activeSubEventModal.local
                          )
                        }
                        className="text-xs font-semibold text-[#08542A] hover:underline inline-flex items-center gap-1"
                      >
                        <PlusCircleIcon className="w-3.5 h-3.5" />
                        <span>Nova sessão</span>
                      </button>
                    )}
                  </div>
                  {!activeSubEventModal.sessoes ||
                  activeSubEventModal.sessoes.length === 0 ? (
                    <p className="text-xs text-neutral-500">
                      Nenhuma sessão adicional cadastrada.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {activeSubEventModal.sessoes.map((sess, i) => (
                        <div
                          key={sess.id}
                          className="rounded-lg bg-[#F7F8F7] border border-neutral-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#08542A] truncate">
                              {sess.titulo || `Sessão ${i + 1}`}
                            </p>
                            <p className="text-neutral-600 tabular-nums">
                              {formatEventSchedule(sess)}
                              {sess.local ? ` · ${sess.local}` : ''}
                            </p>
                          </div>
                          {canManage && (
                            <div className="flex items-center gap-1 shrink-0">
                              {onUpdateSession && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openSessionModal(
                                      'activity',
                                      activeSubEventModal.id,
                                      sess.dataInicio,
                                      sess.local || activeSubEventModal.local,
                                      sess
                                    )
                                  }
                                  className="p-1 rounded text-[#08542A] hover:bg-[#ECFDF3]"
                                >
                                  <EditIcon className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {onDeleteSession && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onDeleteSession(
                                      'activity',
                                      sess.id,
                                      activeSubEventModal.id
                                    )
                                  }
                                  className="p-1 rounded text-[#9E0B0F] hover:bg-red-50"
                                >
                                  <TrashIcon className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-neutral-200 bg-[#F9FAF9] flex flex-wrap items-center justify-end gap-2">
              {canManage ? (
                <>
                  {onCancelSubEvent &&
                    activeSubEventModal.status !== EventStatus.CANCELADO &&
                    activeSubEventModal.status !== EventStatus.ENCERRADO && (
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={async () => {
                          await onCancelSubEvent(event.id, activeSubEventModal.id);
                        }}
                        className="h-9 px-3.5 rounded-xl border border-[#9E0B0F] bg-white hover:bg-red-50 text-[#9E0B0F] text-xs font-semibold"
                      >
                        Cancelar atividade
                      </button>
                    )}
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={async () => {
                      await onDeleteSubEvent(event.id, activeSubEventModal.id);
                      setActiveSubEventId(null);
                    }}
                    className="h-9 px-3.5 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => openEditSubModal(activeSubEventModal)}
                    className="h-9 px-3.5 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <EditIcon className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveSubEventId(null)}
                    className="h-9 px-4 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-700"
                  >
                    Fechar
                  </button>
                  {canEnrollStatus &&
                    activeSubEventModal.status !== EventStatus.CANCELADO && (
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={async () => {
                          await onToggleSubEventEnrollment(
                            event.id,
                            activeSubEventModal.id
                          );
                          setActiveSubEventId(null);
                        }}
                        className={`h-9 px-4 rounded-xl text-xs font-semibold text-white transition-colors ${
                          isEnrolledActive &&
                          resolvedMyEnrollment?.subeventosSelecionados.includes(
                            activeSubEventModal.id
                          )
                            ? 'bg-[#9E0B0F] hover:bg-[#7F080B]'
                            : 'bg-[#29B864] hover:bg-[#219A53]'
                        }`}
                      >
                        {isEnrolledActive &&
                        resolvedMyEnrollment?.subeventosSelecionados.includes(
                          activeSubEventModal.id
                        )
                          ? 'Cancelar inscrição'
                          : 'Inscrever-se nesta atividade'}
                      </button>
                    )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Seleção de atividades ao se inscrever */}
      {enrollSubModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEnrollSubModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-neutral-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-neutral-200 text-center">
              <h3 className="text-lg font-bold text-[#08542A]">
                Deseja realmente se inscrever?
              </h3>
              <p className="text-xs text-neutral-600 mt-0.5">
                Selecione as atividades de <strong>{event.titulo}</strong> que deseja
                participar:
              </p>
            </div>

            <div className="p-5 space-y-2 max-h-64 overflow-y-auto">
              {event.subeventos.map((sub) => {
                const checked = selectedSubsForEnroll.includes(sub.id);
                return (
                  <label
                    key={sub.id}
                    className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#29B864] bg-[#ECFDF3]'
                        : 'border-neutral-200 hover:border-[#0E6935]/40'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedSubsForEnroll((prev) =>
                          prev.includes(sub.id)
                            ? prev.filter((id) => id !== sub.id)
                            : [...prev, sub.id]
                        )
                      }
                      className="mt-0.5 w-4 h-4 accent-[#08542A]"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#08542A]">{sub.titulo}</p>
                      <p className="text-xs text-neutral-600 tabular-nums">
                        {formatEventSchedule(sub)} · {sub.local}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="px-6 py-4 border-t border-neutral-200 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setEnrollSubModalOpen(false)}
                className="min-w-[126px] h-10 px-5 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] text-white text-sm font-semibold transition-colors"
              >
                Agora não
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={async () => {
                  setEnrollSubModalOpen(false);
                  await onEnroll(event.id, selectedSubsForEnroll);
                }}
                className="min-w-[126px] h-10 px-5 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-sm font-semibold transition-colors"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Criar / Editar Atividade */}
      {subFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSubFormOpen(false)}
        >
          <form
            onSubmit={handleSaveSubForm}
            className="w-full max-w-lg bg-white rounded-2xl border border-neutral-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between bg-[#044C23] text-white">
              <h3 className="text-base font-bold">
                {editingSub ? 'Editar atividade' : 'Nova atividade do evento'}
              </h3>
              <button
                type="button"
                onClick={() => setSubFormOpen(false)}
                className="p-1.5 rounded-lg text-white/80 hover:bg-white/15"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 max-h-[70vh] overflow-y-auto">
              {subFormError && (
                <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-center gap-2">
                  <AlertCircleIcon className="w-4 h-4 shrink-0" />
                  <span>{subFormError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_150px] gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Título da atividade
                  </label>
                  <input
                    type="text"
                    value={subTitulo}
                    onChange={(e) => setSubTitulo(e.target.value)}
                    placeholder="Ex: Minicurso de Python"
                    className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 text-sm focus:outline-none focus:border-[#08542A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Tipo
                  </label>
                  <input
                    type="text"
                    value={subTipo}
                    onChange={(e) => setSubTipo(e.target.value)}
                    placeholder="Minicurso"
                    className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 text-sm focus:outline-none focus:border-[#08542A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Data início
                  </label>
                  <input
                    type="date"
                    value={subDataInicio}
                    onChange={(e) => setSubDataInicio(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#0E6935]/60 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Horário início
                  </label>
                  <input
                    type="time"
                    value={subHoraInicio}
                    onChange={(e) => setSubHoraInicio(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#0E6935]/60 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Data término
                  </label>
                  <input
                    type="date"
                    value={subDataFim}
                    onChange={(e) => setSubDataFim(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#0E6935]/60 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Horário término
                  </label>
                  <input
                    type="time"
                    value={subHoraFim}
                    onChange={(e) => setSubHoraFim(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#0E6935]/60 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Local
                  </label>
                  <input
                    type="text"
                    value={subLocal}
                    onChange={(e) => setSubLocal(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Vagas
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={subVagas}
                    onChange={(e) => setSubVagas(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 text-sm tabular-nums"
                  />
                </div>
              </div>

              {editingSub && (
                <div className="flex items-center gap-2 text-xs text-neutral-600">
                  <span>Status atual:</span>
                  <StatusLabel status={editingSub.status} />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#08542A] mb-1">
                  Descrição
                </label>
                <textarea
                  rows={3}
                  value={subDescricao}
                  onChange={(e) => setSubDescricao(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#0E6935]/60 text-sm"
                />
              </div>
            </div>

            <div className="px-5 py-4 border-t border-neutral-200 bg-[#F9FAF9] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSubFormOpen(false)}
                className="h-9 px-4 rounded-xl bg-[#9E0B0F] text-white text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold"
              >
                {editingSub ? 'Salvar atividade' : 'Adicionar atividade'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Criar / Editar Sessão */}
      {sessionModalState.open && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSessionModalState((prev) => ({ ...prev, open: false }))}
        >
          <form
            onSubmit={handleSaveSession}
            className="w-full max-w-md bg-white rounded-2xl border border-neutral-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between bg-[#044C23] text-white">
              <h3 className="text-base font-bold">
                {sessionModalState.editingSession ? 'Editar sessão' : 'Nova sessão'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setSessionModalState((prev) => ({ ...prev, open: false }))
                }
                className="p-1.5 rounded-lg text-white/80 hover:bg-white/15"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              {sessError && (
                <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-center gap-2">
                  <AlertCircleIcon className="w-4 h-4 shrink-0" />
                  <span>{sessError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-[#08542A] mb-1">
                  Título da sessão (opcional)
                </label>
                <input
                  type="text"
                  value={sessTitle}
                  onChange={(e) => setSessTitle(e.target.value)}
                  placeholder="Ex: Encontro 1 — Abertura"
                  className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Data início
                  </label>
                  <input
                    type="date"
                    value={sessStartDate}
                    onChange={(e) => setSessStartDate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#0E6935]/60 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Hora início
                  </label>
                  <input
                    type="time"
                    value={sessStartTime}
                    onChange={(e) => setSessStartTime(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#0E6935]/60 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Data término
                  </label>
                  <input
                    type="date"
                    value={sessEndDate}
                    onChange={(e) => setSessEndDate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#0E6935]/60 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Hora término
                  </label>
                  <input
                    type="time"
                    value={sessEndTime}
                    onChange={(e) => setSessEndTime(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#0E6935]/60 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#08542A] mb-1">
                  Local (opcional)
                </label>
                <input
                  type="text"
                  value={sessLocation}
                  onChange={(e) => setSessLocation(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 text-sm"
                />
              </div>
            </div>

            <div className="px-5 py-4 border-t border-neutral-200 bg-[#F9FAF9] flex justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  setSessionModalState((prev) => ({ ...prev, open: false }))
                }
                className="h-9 px-4 rounded-xl bg-[#9E0B0F] text-white text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold"
              >
                Salvar sessão
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={enrollSimpleConfirmOpen}
        title="Deseja realmente se inscrever?"
        onCancel={() => setEnrollSimpleConfirmOpen(false)}
        onConfirm={() => {
          setEnrollSimpleConfirmOpen(false);
          void onEnroll(event.id, []);
        }}
      />

      <ConfirmModal
        open={cancelEventConfirmOpen}
        title="Deseja cancelar esse evento?"
        description="O status do evento será alterado para Cancelado e não aceitará novas inscrições."
        onCancel={() => setCancelEventConfirmOpen(false)}
        onConfirm={() => {
          setCancelEventConfirmOpen(false);
          void onCancelEvent(event.id);
        }}
      />

      <ConfirmModal
        open={deleteEventConfirmOpen}
        title="Excluir este evento?"
        description="O evento será removido da listagem pública (exclusão lógica) na plataforma SiSA."
        onCancel={() => setDeleteEventConfirmOpen(false)}
        onConfirm={() => {
          setDeleteEventConfirmOpen(false);
          if (onDeleteEvent) {
            void onDeleteEvent(event.id);
          }
        }}
      />

      <ConfirmModal
        open={cancelEnrollConfirmOpen}
        title="Deseja cancelar sua inscrição?"
        onCancel={() => setCancelEnrollConfirmOpen(false)}
        onConfirm={() => {
          setCancelEnrollConfirmOpen(false);
          void onCancelEnrollment(event.id);
        }}
      />
    </div>
  );
};