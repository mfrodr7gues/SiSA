import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircleIcon,
  AwardIcon,
  CalendarIcon,
  CheckCircleIcon,
  CheckSquareIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardIcon,
  CloseIcon,
  DownloadIcon,
  FilterIcon,
  HomeIcon,
  InfoIcon,
  LogOutIcon,
  MenuIcon,
  PlusCircleIcon,
  SearchIcon,
  SettingsIcon,
  SpinnerIcon,
  UserIcon,
} from '../NativeIcons';
import { SisaSidebarLogo } from '../SisaLogo';
import { AccessProfile, UserAccount } from '../../types/auth';
import {
  EnrollmentStatus,
  EventEnrollment,
  EventStatus,
  IssuedCertificate,
  OrganizerView,
  ScientificEvent,
  SubEvent,
} from '../../types/events';
import {
  ApiError,
  attendanceApi,
  certificatesApi,
  eventsApi,
  registrationsApi,
  triggerBlobDownload,
} from '../../api';
import {
  formatDateTimeBR,
  toIsoDateTime,
} from '../../api/mappers';
import { EventGridCard, EventListCard } from './EventCard';
import { EventFormSubmission, EventFormView } from './EventFormView';
import { EventDetailsView } from './EventDetailsView';
import { AttendanceManagerView } from './AttendanceManagerView';
import { CertificatePreviewModal } from './CertificatePreviewModal';
import { OrganizerProfileModal } from './OrganizerProfileModal';
import {
  OrganizerProfileView,
  OrganizerSettingsView,
} from './ProfileAndSettingsViews';
import { OrganizerAvatar, StatusLabel } from './EventCoverArt';
import { ConfirmModal } from './ConfirmModal';

interface OrganizerPortalProps {
  user: UserAccount;
  initialView?: OrganizerView;
  initialEventId?: string | null;
  embeddedInAdmin?: boolean;
  externalActiveView?: OrganizerView;
  externalSelectedEventId?: string | null;
  externalEditingEventId?: string | null;
  externalGlobalSearch?: string;
  onExternalViewChange?: (view: OrganizerView) => void;
  onEventsSynced?: (updatedEvents: ScientificEvent[]) => void;
  onUpdateUser: (updatedUser: UserAccount) => void;
  onLogout: () => void;
}

interface ToastState {
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface PublicOrganizerTarget {
  id: string;
  name: string;
  email: string;
  area: string;
  bio: string;
  photoUrl?: string;
}

const ITEMS_PER_PAGE = 4;

function getGreetingByHour(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export const OrganizerPortal: React.FC<OrganizerPortalProps> = ({
  user,
  initialView = OrganizerView.INICIO,
  initialEventId = null,
  embeddedInAdmin = false,
  externalActiveView,
  externalSelectedEventId,
  externalEditingEventId,
  externalGlobalSearch,
  onExternalViewChange,
  onEventsSynced,
  onUpdateUser,
  onLogout,
}) => {
  const [events, setEvents] = useState<ScientificEvent[]>([]);
  const [myRegistrations, setMyRegistrations] = useState<EventEnrollment[]>([]);
  const [certificates, setCertificates] = useState<IssuedCertificate[]>([]);

  const [loadingEvents, setLoadingEvents] = useState<boolean>(true);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [formSubmitError, setFormSubmitError] = useState<string | null>(null);

  const isAdmin = user.perfil === AccessProfile.ADMINISTRADOR;
  const isParticipant = user.perfil === AccessProfile.PARTICIPANTE;

  const sanitizeInitialView = (v: OrganizerView): OrganizerView => {
    if (
      isParticipant &&
      (v === OrganizerView.MEUS_EVENTOS ||
        v === OrganizerView.CRIAR_EVENTO ||
        v === OrganizerView.EDITAR_EVENTO ||
        v === OrganizerView.GERENCIAR_FREQUENCIA)
    ) {
      return OrganizerView.INICIO;
    }
    return v;
  };

  const [activeView, setActiveView] = useState<OrganizerView>(() =>
    sanitizeInitialView(externalActiveView ?? initialView)
  );
  const [previousView, setPreviousView] = useState<OrganizerView>(OrganizerView.INICIO);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    externalSelectedEventId ?? initialEventId ?? null
  );
  const [detailedEvent, setDetailedEvent] = useState<ScientificEvent | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(
    externalEditingEventId ?? null
  );
  const [attendanceEventId, setAttendanceEventId] = useState<string | null>(
    externalSelectedEventId ?? initialEventId ?? null
  );

  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [globalSearch, setGlobalSearch] = useState<string>(externalGlobalSearch ?? '');

  // Filtros e paginação
  const [exploreStatusFilter, setExploreStatusFilter] = useState<string>('TODOS');
  const [explorePage, setExplorePage] = useState<number>(1);

  const [myEventsSearch, setMyEventsSearch] = useState<string>('');
  const [myEventsStatus, setMyEventsStatus] = useState<string>('TODOS');
  const [myEventsPage, setMyEventsPage] = useState<number>(1);

  const [enrolledSearch, setEnrolledSearch] = useState<string>('');
  const [enrolledStatus, setEnrolledStatus] = useState<string>('TODOS');
  const [enrolledPage, setEnrolledPage] = useState<number>(1);

  const [certSearch, setCertSearch] = useState<string>('');
  const [certSort, setCertSort] = useState<'recent' | 'hours'>('recent');
  const [certPage, setCertPage] = useState<number>(1);

  const [freqSearch, setFreqSearch] = useState<string>('');
  const [freqFilter, setFreqFilter] = useState<'TODOS' | 'ENCERRADOS' | 'ATIVOS'>('TODOS');
  const [freqPage, setFreqPage] = useState<number>(1);

  // Modais
  const [previewCertificate, setPreviewCertificate] = useState<IssuedCertificate | null>(
    null
  );
  const [publicOrganizer, setPublicOrganizer] = useState<PublicOrganizerTarget | null>(
    null
  );
  const [pendingCancelEvent, setPendingCancelEvent] = useState<ScientificEvent | null>(
    null
  );

  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'success') => {
      setToast({ message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (embeddedInAdmin && externalActiveView) {
      setActiveView(externalActiveView);
    }
  }, [embeddedInAdmin, externalActiveView]);

  useEffect(() => {
    if (embeddedInAdmin && externalSelectedEventId) {
      setSelectedEventId(externalSelectedEventId);
      setAttendanceEventId(externalSelectedEventId);
    }
  }, [embeddedInAdmin, externalSelectedEventId]);

  useEffect(() => {
    if (embeddedInAdmin && externalEditingEventId !== undefined) {
      setEditingEventId(externalEditingEventId);
    }
  }, [embeddedInAdmin, externalEditingEventId]);

  useEffect(() => {
    if (embeddedInAdmin && externalGlobalSearch !== undefined) {
      setGlobalSearch(externalGlobalSearch);
      setExplorePage(1);
    }
  }, [embeddedInAdmin, externalGlobalSearch]);

  const loadAllPortalData = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingEvents(true);
      setEventsError(null);
      try {
        const [eventsRes, regsRes, certsRes] = await Promise.all([
          eventsApi.listEvents({ page: 1 }, signal),
          registrationsApi.listMyRegistrations({ page: 1 }, signal),
          certificatesApi.listMyCertificates({ page: 1 }, signal),
        ]);

        if (signal?.aborted) return;

        setEvents(eventsRes.results);
        onEventsSynced?.(eventsRes.results);
        setMyRegistrations(regsRes.results);
        setCertificates(certsRes.results);
      } catch (err) {
        if (signal?.aborted) return;
        setEventsError(
          err instanceof ApiError
            ? err.message
            : 'Não foi possível carregar os eventos do servidor.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoadingEvents(false);
        }
      }
    },
    [onEventsSynced]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAllPortalData(controller.signal);
    return () => controller.abort();
  }, [loadAllPortalData]);

  const fetchFullEventDetails = useCallback(
    async (eventId: string, signal?: AbortSignal) => {
      setLoadingDetails(true);
      try {
        const [evt, actsRes, evtSessionsRes] = await Promise.all([
          eventsApi.getEvent(eventId, signal),
          eventsApi.listActivities({ event: eventId }, signal),
          eventsApi.listEventSessions({ event: eventId }, signal),
        ]);

        if (signal?.aborted) return;

        const activitiesWithSessions = await Promise.all(
          actsRes.results.map(async (act) => {
            try {
              const sRes = await eventsApi.listActivitySessions(
                { activity: act.id },
                signal
              );
              return { ...act, sessoes: sRes.results };
            } catch {
              return act;
            }
          })
        );

        let registrationsList = evt.inscricoes;
        let hasCompleteRegistrationList = false;

        if (evt.organizadorId === user.id || isAdmin) {
          try {
            const regRes = await registrationsApi.listRegistrations(
              { event: eventId },
              signal
            );
            registrationsList = regRes.results;
            hasCompleteRegistrationList = true;
          } catch {
            // Mantém as inscrições retornadas pelo getEvent.
          }
        }

        // Cada atividade recebe sua própria contagem de inscrições ativas.
        // A inscrição principal continua sendo contada separadamente no evento.
        const activitiesWithCounts = activitiesWithSessions.map((activity) => {
          if (!hasCompleteRegistrationList) {
            return activity;
          }

          const activeActivityRegistrations = (registrationsList ?? [])
            .filter(
              (registration) =>
                registration.status === EnrollmentStatus.CONFIRMADA
            )
            .flatMap((registration) =>
              (registration.activityRegistrations ?? []).filter(
                (activityRegistration) =>
                  activityRegistration.activityId === activity.id &&
                  activityRegistration.status === EnrollmentStatus.CONFIRMADA
              )
            );

          // Evita contar a mesma pessoa mais de uma vez na mesma atividade.
          const participantIds = new Set<string>();
          const fallbackRegistrationIds = new Set<string>();

          for (const registration of activeActivityRegistrations) {
            if (registration.participantId) {
              participantIds.add(registration.participantId);
            } else {
              fallbackRegistrationIds.add(registration.id);
            }
          }

          return {
            ...activity,
            vagasOcupadas:
              participantIds.size + fallbackRegistrationIds.size,
            inscritosIds: Array.from(participantIds),
          };
        });

        const merged: ScientificEvent = {
          ...evt,
          subeventos:
            activitiesWithCounts.length > 0
              ? activitiesWithCounts
              : evt.subeventos,
          sessoes:
            evtSessionsRes.results.length > 0 ? evtSessionsRes.results : evt.sessoes,
          inscricoes: registrationsList,
        };

        if (!signal?.aborted) {
          setDetailedEvent(merged);
          setEvents((prev) =>
            prev.map((item) => (item.id === merged.id ? merged : item))
          );
        }
      } catch (err) {
        if (!signal?.aborted && err instanceof ApiError) {
          notify(err.message, 'error');
        }
      } finally {
        if (!signal?.aborted) {
          setLoadingDetails(false);
        }
      }
    },
    [isAdmin, notify, user.id]
  );

  useEffect(() => {
    const targetId =
      activeView === OrganizerView.DETALHES_EVENTO
        ? selectedEventId
        : activeView === OrganizerView.EDITAR_EVENTO
          ? editingEventId
          : null;

    if (!targetId) {
      setDetailedEvent(null);
      return;
    }

    const controller = new AbortController();
    void fetchFullEventDetails(targetId, controller.signal);
    return () => controller.abort();
  }, [activeView, selectedEventId, editingEventId, fetchFullEventDetails]);

  const myOwnedEvents = useMemo(
    () => events.filter((evt) => evt.organizadorId === user.id),
    [events, user.id]
  );

  const featuredEvents = useMemo(() => {
    const highlighted = events.filter((evt) => evt.destaque);
    return (highlighted.length >= 3 ? highlighted : events).slice(0, 3);
  }, [events]);

  const recentEvents = useMemo(() => {
    const nonFeatured = events.filter((evt) => !evt.destaque);
    return (nonFeatured.length >= 3 ? nonFeatured : events).slice(0, 3);
  }, [events]);

  const registrationsByEventId = useMemo(() => {
    const map = new Map<string, EventEnrollment>();
    for (const reg of myRegistrations) {
      if (reg.eventId) {
        map.set(reg.eventId, reg);
      }
    }
    return map;
  }, [myRegistrations]);

  const myEnrolledEntries = useMemo(() => {
    const eventsById = new Map(events.map((e) => [e.id, e]));
    return myRegistrations.map((reg) => {
      const matched = eventsById.get(reg.eventId);
      if (matched) return { registration: reg, event: matched };
      const placeholder: ScientificEvent = {
        id: reg.eventId,
        titulo: reg.eventTitle || 'Evento inscrito',
        descricao: '',
        tipo: 'Evento Científico',
        area: 'Evento Científico',
        organizadorId: '',
        organizadorNome: 'IFCE Campus Cedro',
        organizadorEmail: '',
        organizadorArea: '',
        organizadorBio: '',
        dataInicio: '',
        horaInicio: '08:00',
        dataFim: '',
        horaFim: '17:00',
        local: 'IFCE Campus Cedro',
        vagas: 1,
        cargaHoraria: 0,
        cargaHorariaMinutos: 0,
        status: EventStatus.EM_BREVE,
        bannerTheme: 'emerald',
        subeventos: [],
        inscricoes: [reg],
        listaFrequenciaGerada: false,
        certificadosDisponibilizados: false,
      };
      return { registration: reg, event: placeholder };
    });
  }, [events, myRegistrations]);

  const navigateTo = (view: OrganizerView) => {
    const resolvedView =
      isParticipant &&
      (view === OrganizerView.MEUS_EVENTOS ||
        view === OrganizerView.CRIAR_EVENTO ||
        view === OrganizerView.EDITAR_EVENTO ||
        view === OrganizerView.GERENCIAR_FREQUENCIA)
        ? OrganizerView.INICIO
        : view;
    setFormSubmitError(null);
    setActiveView(resolvedView);
    onExternalViewChange?.(resolvedView);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEventDetails = (eventId: string) => {
    if (activeView !== OrganizerView.DETALHES_EVENTO) {
      setPreviousView(activeView);
    }
    setSelectedEventId(eventId);
    navigateTo(OrganizerView.DETALHES_EVENTO);
  };

  const openCreateEvent = () => {
    setPreviousView(activeView);
    setEditingEventId(null);
    setFormSubmitError(null);
    navigateTo(OrganizerView.CRIAR_EVENTO);
  };

  const openEditEvent = (event: ScientificEvent) => {
    setPreviousView(OrganizerView.DETALHES_EVENTO);
    setEditingEventId(event.id);
    setFormSubmitError(null);
    navigateTo(OrganizerView.EDITAR_EVENTO);
  };

  const openAttendancePage = (event: ScientificEvent) => {
    if (activeView !== OrganizerView.GERENCIAR_FREQUENCIA) {
      setPreviousView(activeView);
    }
    setAttendanceEventId(event.id);
    navigateTo(OrganizerView.GERENCIAR_FREQUENCIA);
  };

  const openOrganizerModal = (event: ScientificEvent) => {
    setPublicOrganizer({
      id: event.organizadorId,
      name: event.organizadorNome,
      email: event.organizadorEmail || 'organizador@ifce.edu.br',
      area: event.organizadorArea,
      bio: event.organizadorBio,
    });
  };


  // --- OPERAÇÕES COM A API REST ---

  const handleSubmitEventForm = async (payload: EventFormSubmission) => {
    setIsMutating(true);
    setFormSubmitError(null);

    try {
      const apiPayload = {
        title: payload.titulo,
        description: payload.descricao,
        type: payload.tipo,
        area: payload.area,
        location: payload.local,
        start_at: toIsoDateTime(payload.dataInicio, payload.horaInicio),
        end_at: toIsoDateTime(payload.dataFim, payload.horaFim),
        registration_start: payload.inscricaoInicio,
        registration_end: payload.inscricaoFim,
        capacity: payload.vagas,
        bannerFile: payload.bannerFile ?? null,

        // Identificador do organizador autenticado
        organizer: user.id,
      };

      if (activeView === OrganizerView.EDITAR_EVENTO && editingEventId) {
        const updated = await eventsApi.updateEvent(editingEventId, apiPayload);

        await loadAllPortalData();
        setSelectedEventId(updated.id);
        setEditingEventId(null);
        navigateTo(OrganizerView.DETALHES_EVENTO);
        notify('Evento atualizado com sucesso.', 'success');
        return;
      }

      const created = await eventsApi.createEvent(apiPayload);

      if (payload.subeventos.length > 0) {
        for (const sub of payload.subeventos) {
          await eventsApi.createActivity({
            event: created.id,
            title: sub.titulo,
            description: sub.descricao,
            type: sub.tipo || 'Atividade',
            location: sub.local,
            start_at: toIsoDateTime(sub.dataInicio, sub.horaInicio),
            end_at: toIsoDateTime(sub.dataFim, sub.horaFim),
            registration_start: payload.inscricaoInicio,
            registration_end: payload.inscricaoFim,
            capacity: sub.vagas,
          });
        }
      }

      await loadAllPortalData();
      setSelectedEventId(created.id);
      navigateTo(OrganizerView.DETALHES_EVENTO);

      notify(
        `Evento "${created.titulo}" publicado com sucesso no SiSA.`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Não foi possível salvar o evento na API.';

      setFormSubmitError(msg);
      notify(msg, 'error');
    } finally {
      setIsMutating(false);
    }
  };

  const handleCancelOwnedEvent = async (eventId: string) => {
    setIsMutating(true);
    try {
      const updated = await eventsApi.cancelEvent(eventId);
      await loadAllPortalData();
      if (selectedEventId === eventId) {
        await fetchFullEventDetails(eventId);
      }
      notify(`Evento "${updated.titulo}" cancelado.`, 'info');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível cancelar o evento.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteOwnedEvent = async (eventId: string) => {
    setIsMutating(true);
    try {
      await eventsApi.deleteEvent(eventId);
      await loadAllPortalData();
      navigateTo(isAdmin ? OrganizerView.EXPLORAR : OrganizerView.MEUS_EVENTOS);
      notify('Evento excluído com sucesso.', 'info');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível excluir o evento.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleEnrollInEvent = async (eventId: string, selectedSubEventIds: string[]) => {
    setIsMutating(true);
    try {
      const registration = await registrationsApi.enrollInEvent(eventId);
      for (const subId of selectedSubEventIds) {
        try {
          await registrationsApi.enrollInActivity(registration.id, subId);
        } catch {
          // Falhas individuais em atividades não impedem a confirmação principal
        }
      }
      await loadAllPortalData();
      if (selectedEventId === eventId) {
        await fetchFullEventDetails(eventId);
      }
      notify('Inscrição confirmada com sucesso.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível concluir a inscrição.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleCancelEnrollment = async (eventId: string) => {
    const reg = registrationsByEventId.get(eventId);
    if (!reg) {
      notify('Inscrição ativa não encontrada para este evento.', 'error');
      return;
    }

    setIsMutating(true);
    try {
      await registrationsApi.cancelRegistration(reg.id);
      await loadAllPortalData();
      if (selectedEventId === eventId) {
        await fetchFullEventDetails(eventId);
      }
      notify('Inscrição cancelada.', 'info');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível cancelar a inscrição.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleReactivateEnrollment = async (registrationId: string) => {
    setIsMutating(true);
    try {
      const reactivated = await registrationsApi.reactivateRegistration(registrationId);
      await loadAllPortalData();
      if (selectedEventId && reactivated.eventId === selectedEventId) {
        await fetchFullEventDetails(selectedEventId);
      }
      notify('Inscrição reativada com sucesso.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível reativar a inscrição.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleToggleSubEventEnrollment = async (eventId: string, subEventId: string) => {
    const reg = registrationsByEventId.get(eventId);
    setIsMutating(true);
    try {
      if (!reg || reg.status === EnrollmentStatus.CANCELADA) {
        const activeReg =
          reg?.status === EnrollmentStatus.CANCELADA
            ? await registrationsApi.reactivateRegistration(reg.id)
            : await registrationsApi.enrollInEvent(eventId);
        await registrationsApi.enrollInActivity(activeReg.id, subEventId);
        notify('Inscrição confirmada na atividade selecionada.', 'success');
      } else {
        const existingActivityReg = reg.activityRegistrations?.find(
          (a) =>
            a.activityId === subEventId && a.status === EnrollmentStatus.CONFIRMADA
        );
        if (existingActivityReg) {
          await registrationsApi.cancelActivityRegistration(existingActivityReg.id);
          notify('Inscrição na atividade cancelada.', 'info');
        } else {
          await registrationsApi.enrollInActivity(reg.id, subEventId);
          notify('Inscrição confirmada na atividade selecionada.', 'success');
        }
      }

      await loadAllPortalData();
      if (selectedEventId === eventId) {
        await fetchFullEventDetails(eventId);
      }
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível atualizar a inscrição na atividade.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleAddSubEvent = async (
    eventId: string,
    subData: Omit<SubEvent, 'id' | 'inscritosIds' | 'bannerTheme'>
  ) => {
    setIsMutating(true);
    try {
      const parentEvent = events.find((e) => e.id === eventId) ?? detailedEvent;
      await eventsApi.createActivity({
        event: eventId,
        title: subData.titulo,
        description: subData.descricao,
        type: subData.tipo || 'Atividade',
        location: subData.local,
        start_at: toIsoDateTime(subData.dataInicio, subData.horaInicio),
        end_at: toIsoDateTime(subData.dataFim, subData.horaFim),
        registration_start: parentEvent?.inscricaoInicio,
        registration_end: parentEvent?.inscricaoFim,
        capacity: subData.vagas,
      });
      await fetchFullEventDetails(eventId);
      notify(`Atividade "${subData.titulo}" adicionada ao evento.`, 'success');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível criar a atividade.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleUpdateSubEvent = async (
    eventId: string,
    subEventId: string,
    updates: Partial<SubEvent>
  ) => {
    setIsMutating(true);
    try {
      await eventsApi.patchActivity(subEventId, {
        event: eventId,
        title: updates.titulo,
        description: updates.descricao,
        type: updates.tipo,
        location: updates.local,
        start_at:
          updates.dataInicio && updates.horaInicio
            ? toIsoDateTime(updates.dataInicio, updates.horaInicio)
            : undefined,
        end_at:
          updates.dataFim && updates.horaFim
            ? toIsoDateTime(updates.dataFim, updates.horaFim)
            : undefined,
        capacity: updates.vagas,
      });
      await fetchFullEventDetails(eventId);
      notify('Atividade atualizada com sucesso.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível atualizar a atividade.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleCancelSubEvent = async (eventId: string, subEventId: string) => {
    setIsMutating(true);
    try {
      await eventsApi.cancelActivity(subEventId);
      await fetchFullEventDetails(eventId);
      notify('Atividade cancelada.', 'info');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível cancelar a atividade.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteSubEvent = async (eventId: string, subEventId: string) => {
    setIsMutating(true);
    try {
      await eventsApi.deleteActivity(subEventId);
      await fetchFullEventDetails(eventId);
      notify('Atividade removida do evento.', 'info');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível remover a atividade.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleAddSession = async (
    targetType: 'event' | 'activity',
    targetId: string,
    payload: { title?: string; start_at: string; end_at: string; location?: string }
  ) => {
    setIsMutating(true);
    try {
      if (targetType === 'event') {
        await eventsApi.createEventSession({ event: targetId, ...payload });
      } else {
        await eventsApi.createActivitySession({ activity: targetId, ...payload });
      }
      if (selectedEventId) {
        await fetchFullEventDetails(selectedEventId);
      }
      notify('Sessão adicionada com sucesso.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível adicionar a sessão.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleUpdateSession = async (
    targetType: 'event' | 'activity',
    sessionId: string,
    payload: { title?: string; start_at: string; end_at: string; location?: string }
  ) => {
    setIsMutating(true);
    try {
      if (targetType === 'event') {
        await eventsApi.updateEventSession(sessionId, payload);
      } else {
        await eventsApi.updateActivitySession(sessionId, payload);
      }
      if (selectedEventId) {
        await fetchFullEventDetails(selectedEventId);
      }
      notify('Sessão atualizada com sucesso.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível atualizar a sessão.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleDeleteSession = async (
    targetType: 'event' | 'activity',
    sessionId: string
  ) => {
    setIsMutating(true);
    try {
      if (targetType === 'event') {
        await eventsApi.deleteEventSession(sessionId);
      } else {
        await eventsApi.deleteActivitySession(sessionId);
      }
      if (selectedEventId) {
        await fetchFullEventDetails(selectedEventId);
      }
      notify('Sessão removida.', 'info');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Não foi possível remover a sessão.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleDownloadCertificate = async (cert: IssuedCertificate) => {
    try {
      const { blob, filename } = await certificatesApi.downloadCertificatePdf(cert.id);
      triggerBlobDownload(blob, filename);
      notify(`Certificado de "${cert.eventoTitulo}" baixado com sucesso.`, 'success');
    } catch (err) {
      notify(
        err instanceof ApiError ? err.message : 'Erro ao baixar o certificado PDF.',
        'error'
      );
    }
  };

  const handleDownloadEventAttendancePdf = async (evt: ScientificEvent) => {
    try {
      const { blob, filename } = await attendanceApi.downloadEventAttendancePdf(evt.id);
      triggerBlobDownload(blob, filename);
      notify(`Lista de frequência de "${evt.titulo}" baixada em PDF.`, 'success');
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível baixar o PDF da lista de frequência.',
        'error'
      );
    }
  };

  // --- DADOS FILTRADOS ---
  const filteredExploreEvents = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return events.filter((evt) => {
      const matchesStatus =
        exploreStatusFilter === 'TODOS' || evt.status === exploreStatusFilter;
      const matchesText =
        !q ||
        evt.titulo.toLowerCase().includes(q) ||
        evt.descricao.toLowerCase().includes(q) ||
        evt.organizadorNome.toLowerCase().includes(q) ||
        evt.local.toLowerCase().includes(q) ||
        evt.area.toLowerCase().includes(q) ||
        evt.tipo.toLowerCase().includes(q);
      return matchesStatus && matchesText;
    });
  }, [events, globalSearch, exploreStatusFilter]);

  const filteredMyEvents = useMemo(() => {
    const q = myEventsSearch.trim().toLowerCase();
    return myOwnedEvents.filter((evt) => {
      const matchesStatus =
        myEventsStatus === 'TODOS' || evt.status === myEventsStatus;
      const matchesText =
        !q ||
        evt.titulo.toLowerCase().includes(q) ||
        evt.descricao.toLowerCase().includes(q) ||
        evt.local.toLowerCase().includes(q);
      return matchesStatus && matchesText;
    });
  }, [myOwnedEvents, myEventsSearch, myEventsStatus]);

  const filteredEnrolledEntries = useMemo(() => {
    const q = enrolledSearch.trim().toLowerCase();
    return myEnrolledEntries.filter(({ event: evt, registration }) => {
      const matchesStatus =
        enrolledStatus === 'TODOS' ||
        (enrolledStatus === 'CANCELADAS'
          ? registration.status === EnrollmentStatus.CANCELADA
          : enrolledStatus === 'ATIVAS'
            ? registration.status === EnrollmentStatus.CONFIRMADA
            : evt.status === enrolledStatus);
      const matchesText =
        !q ||
        evt.titulo.toLowerCase().includes(q) ||
        evt.organizadorNome.toLowerCase().includes(q) ||
        evt.local.toLowerCase().includes(q);
      return matchesStatus && matchesText;
    });
  }, [myEnrolledEntries, enrolledSearch, enrolledStatus]);

  const filteredCertificates = useMemo(() => {
    const q = certSearch.trim().toLowerCase();
    const list = certificates.filter(
      (cert) =>
        !q ||
        cert.eventoTitulo.toLowerCase().includes(q) ||
        cert.codigoValidacao.toLowerCase().includes(q) ||
        cert.organizadorNome.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) =>
      certSort === 'hours' ? b.cargaHorariaMinutos - a.cargaHorariaMinutos : 0
    );
  }, [certificates, certSearch, certSort]);

  const filteredFrequencyEvents = useMemo(() => {
    const q = freqSearch.trim().toLowerCase();
    const sourceEvents = isParticipant
      ? myEnrolledEntries
          .filter((e) => e.registration.status === EnrollmentStatus.CONFIRMADA)
          .map((e) => e.event)
      : isAdmin
        ? events
        : myOwnedEvents;

    return sourceEvents.filter((evt) => {
      const matchesText =
        !q ||
        evt.titulo.toLowerCase().includes(q) ||
        evt.local.toLowerCase().includes(q);
      if (!matchesText) return false;
      if (freqFilter === 'ENCERRADOS') return evt.status === EventStatus.ENCERRADO;
      if (freqFilter === 'ATIVOS') {
        return (
          evt.status !== EventStatus.ENCERRADO &&
          evt.status !== EventStatus.CANCELADO
        );
      }
      return true;
    });
  }, [isParticipant, isAdmin, events, myEnrolledEntries, myOwnedEvents, freqSearch, freqFilter]);

  const selectedEvent = useMemo(() => {
    if (detailedEvent && detailedEvent.id === selectedEventId) return detailedEvent;
    return events.find((e) => e.id === selectedEventId) ?? events[0] ?? null;
  }, [detailedEvent, events, selectedEventId]);

  const editingEvent = useMemo(() => {
    if (detailedEvent && detailedEvent.id === editingEventId) return detailedEvent;
    return events.find((e) => e.id === editingEventId) ?? null;
  }, [detailedEvent, events, editingEventId]);

  const attendanceEvent = useMemo(
    () =>
      events.find((e) => e.id === attendanceEventId) ??
      myOwnedEvents[0] ??
      events[0] ??
      null,
    [events, attendanceEventId, myOwnedEvents]
  );

  const primaryNav = [
    { id: OrganizerView.INICIO, label: 'Início', icon: HomeIcon },
    ...(!isParticipant
      ? [{ id: OrganizerView.MEUS_EVENTOS, label: 'Meus eventos', icon: CalendarIcon }]
      : []),
    {
      id: OrganizerView.MINHAS_INSCRICOES,
      label: 'Minhas inscrições',
      icon: CheckSquareIcon,
    },
    { id: OrganizerView.CERTIFICADOS, label: 'Certificados', icon: AwardIcon },
    { id: OrganizerView.FREQUENCIAS, label: 'Frequências', icon: ClipboardIcon },
  ];

  const accountNav = [
    { id: OrganizerView.MEU_PERFIL, label: 'Meu perfil', icon: UserIcon },
    { id: OrganizerView.CONFIGURACOES, label: 'Configurações', icon: SettingsIcon },
  ];

  const isNavItemActive = (id: OrganizerView): boolean => {
    if (activeView === id) return true;
    if (
      !isParticipant &&
      id === OrganizerView.MEUS_EVENTOS &&
      (activeView === OrganizerView.CRIAR_EVENTO ||
        activeView === OrganizerView.EDITAR_EVENTO ||
        (activeView === OrganizerView.DETALHES_EVENTO &&
          selectedEvent?.organizadorId === user.id))
    ) {
      return true;
    }
    if (
      id === OrganizerView.FREQUENCIAS &&
      activeView === OrganizerView.GERENCIAR_FREQUENCIA
    ) {
      return true;
    }
    if (
      isParticipant &&
      id === OrganizerView.MINHAS_INSCRICOES &&
      activeView === OrganizerView.DETALHES_EVENTO &&
      previousView === OrganizerView.MINHAS_INSCRICOES
    ) {
      return true;
    }
    if (
      id === OrganizerView.INICIO &&
      (activeView === OrganizerView.EXPLORAR ||
        (activeView === OrganizerView.DETALHES_EVENTO &&
          (isParticipant
            ? previousView !== OrganizerView.MINHAS_INSCRICOES
            : selectedEvent?.organizadorId !== user.id)))
    ) {
      return true;
    }
    return false;
  };

  const renderPagination = (
    totalItems: number,
    currentPage: number,
    onPageChange: (page: number) => void
  ) => {
    const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
    if (totalPages <= 1) return null;
    const pages = Array.from({ length: totalPages }, (_, idx) => idx + 1);

    return (
      <nav aria-label="Paginação" className="pt-4 flex items-center justify-end gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Página anterior"
          className="h-8 px-2.5 rounded-lg border border-[#0E6935]/40 bg-white text-xs font-semibold text-[#08542A] hover:bg-[#ECFDF3] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronLeftIcon className="w-3.5 h-3.5" />
        </button>

        {pages.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            aria-current={p === currentPage ? 'page' : undefined}
            className={`w-8 h-8 rounded-lg text-xs font-bold tabular-nums transition-colors ${
              p === currentPage
                ? 'bg-[#044C23] text-white'
                : 'border border-[#0E6935]/40 bg-white text-[#08542A] hover:bg-[#ECFDF3]'
            }`}
          >
            {p}
          </button>
        ))}

        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Próxima página"
          className="h-8 px-2.5 rounded-lg border border-[#0E6935]/40 bg-white text-xs font-semibold text-[#08542A] hover:bg-[#ECFDF3] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ChevronRightIcon className="w-3.5 h-3.5" />
        </button>
      </nav>
    );
  };

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-white border-r border-neutral-200 select-none">
      <div className="h-16 flex items-center justify-between px-4 border-b border-[#0E6935]/45 shrink-0">
        <button
          type="button"
          onClick={() => navigateTo(OrganizerView.INICIO)}
          aria-label="Ir para o início do SiSA"
          className="focus-visible:outline-2 focus-visible:outline-[#0B532B] rounded-lg"
        >
          <SisaSidebarLogo />
        </button>

        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fechar menu"
            className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav
        aria-label={isParticipant ? 'Menu do participante' : 'Menu do organizador'}
        className="flex-1 px-3 py-4 space-y-1"
      >
        {primaryNav.map((item) => {
          const Icon = item.icon;
          const active = isNavItemActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-colors text-sm ${
                active
                  ? 'bg-[#D6E2DC] text-[#08542A] font-bold shadow-2xs'
                  : 'text-[#08542A] hover:bg-[#EEF4F0] font-medium'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        <div className="py-3">
          <div className="h-[1px] bg-[#0E6935]/40 mx-1" />
        </div>

        {accountNav.map((item) => {
          const Icon = item.icon;
          const active = isNavItemActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-colors text-sm ${
                active
                  ? 'bg-[#D6E2DC] text-[#08542A] font-bold shadow-2xs'
                  : 'text-[#08542A] hover:bg-[#EEF4F0] font-medium'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-[#9E0B0F] hover:bg-red-50 transition-colors"
        >
          <LogOutIcon className="w-4 h-4 shrink-0" />
          <span>Sair</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={
        embeddedInAdmin
          ? 'flex-1 min-w-0 flex flex-col'
          : 'min-h-screen w-full bg-[#FAFBF9] text-neutral-900 flex'
      }
    >
      {!embeddedInAdmin && (
        <aside className="hidden lg:block w-[224px] shrink-0 sticky top-0 h-screen z-20">
          {renderSidebarContent(false)}
        </aside>
      )}

      {!embeddedInAdmin && mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/45 flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-64 max-w-[82vw] h-full"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      <div
        className={
          embeddedInAdmin
            ? 'flex-1 min-w-0 flex flex-col'
            : 'flex-1 min-w-0 flex flex-col min-h-screen'
        }
      >
        {!embeddedInAdmin && (
          <header className="h-16 bg-[#044C23] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-10 shadow-xs">
            <div className="flex items-center gap-2 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menu de navegação"
                className="p-2 rounded-lg text-white hover:bg-white/10"
              >
                <MenuIcon className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 max-w-xl mx-auto">
              <div className="relative">
                <SearchIcon className="w-4 h-4 text-[#08542A] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => {
                    const val = e.target.value;
                    setGlobalSearch(val);
                    setExplorePage(1);
                    if (val.trim().length > 0 && activeView !== OrganizerView.EXPLORAR) {
                      setActiveView(OrganizerView.EXPLORAR);
                    }
                  }}
                  placeholder="Pesquisar por eventos..."
                  aria-label="Pesquisar por eventos"
                  className="w-full h-10 pl-10 pr-9 rounded-full bg-white text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#29B864] transition-all"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => setGlobalSearch('')}
                    aria-label="Limpar busca"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-neutral-500 hover:text-neutral-900"
                  >
                    <CloseIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigateTo(OrganizerView.MEU_PERFIL)}
              aria-label={`Meu perfil — ${user.nome}`}
              title={`${user.nome} · ${
                isAdmin ? 'Administrador' : isParticipant ? 'Participante' : 'Organizador'
              }`}
              className="rounded-full ring-2 ring-white/80 hover:ring-[#29B864] transition-all shrink-0"
            >
              <OrganizerAvatar name={user.nome} photoUrl={user.fotoUrl} size="md" />
            </button>
          </header>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-9 py-6 sm:py-8 max-w-[1180px] w-full mx-auto">
          {eventsError && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800 flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2">
                <AlertCircleIcon className="w-4 h-4 shrink-0" />
                {eventsError}
              </span>
              <button
                type="button"
                onClick={() => void loadAllPortalData()}
                className="font-bold underline shrink-0"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {/* 1. TELA INICIAL */}
          {activeView === OrganizerView.INICIO && (
            <div className="space-y-8">
              <header>
                <h1 className="text-2xl sm:text-[28px] font-bold text-[#08542A] tracking-tight">
                  {getGreetingByHour()}, {user.nome}!
                </h1>
                <p className="mt-1 text-sm text-neutral-700">
                  Gerencie e participe de eventos do seu interesse.
                </p>
              </header>

              {loadingEvents && events.length === 0 ? (
                <div className="rounded-2xl border border-neutral-200 bg-white p-12 flex items-center justify-center gap-2.5 text-sm text-[#08542A]">
                  <SpinnerIcon className="w-5 h-5" />
                  <span>Carregando eventos da plataforma...</span>
                </div>
              ) : (
                <>
                  <section aria-labelledby="heading-destaques" className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <h2
                        id="heading-destaques"
                        className="text-xl font-bold text-[#08542A] tracking-tight"
                      >
                        Eventos em destaque
                      </h2>
                      <button
                        type="button"
                        onClick={() => navigateTo(OrganizerView.EXPLORAR)}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[#08542A] hover:underline whitespace-nowrap"
                      >
                        <span>Ver mais</span>
                        <ChevronRightIcon className="w-4 h-4" />
                      </button>
                    </div>

                    {featuredEvents.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#0E6935]/40 bg-white p-8 text-center text-sm text-neutral-600">
                        Nenhum evento cadastrado no servidor no momento.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {featuredEvents.map((evt) => (
                          <EventGridCard
                            key={evt.id}
                            event={evt}
                            onViewDetails={openEventDetails}
                            onOpenOrganizer={openOrganizerModal}
                          />
                        ))}
                      </div>
                    )}
                  </section>

                  {isParticipant ? (
                    <section aria-labelledby="heading-eventos-recentes" className="space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <h2
                          id="heading-eventos-recentes"
                          className="text-xl font-bold text-[#08542A] tracking-tight"
                        >
                          Eventos recentes
                        </h2>
                        <button
                          type="button"
                          onClick={() => navigateTo(OrganizerView.EXPLORAR)}
                          className="inline-flex items-center gap-1 text-sm font-semibold text-[#08542A] hover:underline whitespace-nowrap"
                        >
                          <span>Ver mais</span>
                          <ChevronRightIcon className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {recentEvents.map((evt) => (
                          <EventGridCard
                            key={evt.id}
                            event={evt}
                            onViewDetails={openEventDetails}
                            onOpenOrganizer={openOrganizerModal}
                          />
                        ))}
                      </div>
                    </section>
                  ) : (
                    <section aria-labelledby="heading-meus-eventos-home" className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2
                          id="heading-meus-eventos-home"
                          className="text-xl font-bold text-[#08542A] tracking-tight"
                        >
                          Meus eventos
                        </h2>

                        <div className="flex items-center gap-3">
                          {myOwnedEvents.length > 0 && (
                            <button
                              type="button"
                              onClick={() => navigateTo(OrganizerView.MEUS_EVENTOS)}
                              className="inline-flex items-center gap-1 text-sm font-semibold text-[#08542A] hover:underline whitespace-nowrap"
                            >
                              <span>Ver todos</span>
                              <ChevronRightIcon className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={openCreateEvent}
                            className="h-9 px-4 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                          >
                            <PlusCircleIcon className="w-4 h-4" />
                            <span>Criar evento</span>
                          </button>
                        </div>
                      </div>

                      {myOwnedEvents.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-[#0E6935]/40 bg-white p-10 text-center">
                          <p className="text-sm font-semibold text-[#08542A]">
                            Você ainda não criou nenhum evento científico.
                          </p>
                          <button
                            type="button"
                            onClick={openCreateEvent}
                            className="mt-4 h-9 px-5 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <PlusCircleIcon className="w-4 h-4" />
                            <span>Criar primeiro evento</span>
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                          {myOwnedEvents.slice(0, 3).map((evt) => (
                            <EventGridCard
                              key={evt.id}
                              event={evt}
                              onViewDetails={openEventDetails}
                              onOpenOrganizer={openOrganizerModal}
                            />
                          ))}
                        </div>
                      )}
                    </section>
                  )}
                </>
              )}
            </div>
          )}

          {/* 2. EXPLORAR EVENTOS */}
          {activeView === OrganizerView.EXPLORAR && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-[#08542A] tracking-tight">
                    Explorar eventos do campus
                  </h1>
                  <p className="mt-0.5 text-sm text-neutral-700">
                    Acompanhe e participe dos eventos acadêmicos e científicos do IFCE
                    Campus Cedro.
                  </p>
                </div>

                <div className="relative inline-flex items-center shrink-0">
                  <FilterIcon className="w-3.5 h-3.5 text-[#08542A] absolute left-3 pointer-events-none" />
                  <select
                    aria-label="Filtrar eventos por status"
                    value={exploreStatusFilter}
                    onChange={(e) => {
                      setExploreStatusFilter(e.target.value);
                      setExplorePage(1);
                    }}
                    className="h-9 pl-8 pr-7 rounded-xl border border-[#0E6935]/60 bg-white text-xs font-semibold text-[#08542A] focus:outline-none focus:border-[#08542A]"
                  >
                    <option value="TODOS">Filtrar: Todos</option>
                    {Object.values(EventStatus).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredExploreEvents.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#0E6935]/40 bg-white p-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#08542A]">
                    Nenhum evento encontrado com os filtros aplicados.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setGlobalSearch('');
                      setExploreStatusFilter('TODOS');
                    }}
                    className="text-xs font-semibold text-[#29B864] underline"
                  >
                    Limpar busca e filtros
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {filteredExploreEvents
                      .slice((explorePage - 1) * 6, (explorePage - 1) * 6 + 6)
                      .map((evt) => (
                        <EventGridCard
                          key={evt.id}
                          event={evt}
                          onViewDetails={openEventDetails}
                          onOpenOrganizer={openOrganizerModal}
                        />
                      ))}
                  </div>
                  {filteredExploreEvents.length > 6 && (
                    <div className="flex justify-end gap-1.5 pt-2">
                      {Array.from(
                        { length: Math.ceil(filteredExploreEvents.length / 6) },
                        (_, i) => i + 1
                      ).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setExplorePage(p)}
                          className={`w-8 h-8 rounded-lg text-xs font-bold tabular-nums ${
                            p === explorePage
                              ? 'bg-[#044C23] text-white'
                              : 'border border-[#0E6935]/40 bg-white text-[#08542A]'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* 3. MEUS EVENTOS */}
          {!isParticipant && activeView === OrganizerView.MEUS_EVENTOS && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
                    Meus eventos
                  </h1>
                  <p className="mt-0.5 text-sm text-neutral-700">
                    Aqui estão os eventos que você organiza. Gerencie, acompanhe e mantenha
                    tudo em dia.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openCreateEvent}
                  className="h-10 px-5 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap self-start shrink-0 shadow-xs"
                >
                  <PlusCircleIcon className="w-4 h-4" />
                  <span>Criar evento</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <SearchIcon className="w-4 h-4 text-[#08542A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={myEventsSearch}
                    onChange={(e) => {
                      setMyEventsSearch(e.target.value);
                      setMyEventsPage(1);
                    }}
                    placeholder='Buscar em "Meus Eventos"...'
                    className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:border-[#08542A]"
                  />
                </div>

                <div className="relative inline-flex items-center shrink-0">
                  <FilterIcon className="w-3.5 h-3.5 text-[#08542A] absolute left-3 pointer-events-none" />
                  <select
                    aria-label="Filtrar meus eventos por status"
                    value={myEventsStatus}
                    onChange={(e) => {
                      setMyEventsStatus(e.target.value);
                      setMyEventsPage(1);
                    }}
                    className="h-9 pl-8 pr-7 rounded-xl border border-[#0E6935]/60 bg-white text-xs font-semibold text-[#08542A] focus:outline-none focus:border-[#08542A]"
                  >
                    <option value="TODOS">Filtrar</option>
                    {Object.values(EventStatus).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredMyEvents.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#0E6935]/40 bg-white p-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#08542A]">
                    Nenhum evento encontrado na sua organização.
                  </p>
                  <button
                    type="button"
                    onClick={openCreateEvent}
                    className="mt-2 h-9 px-4 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <PlusCircleIcon className="w-4 h-4" />
                    <span>Criar novo evento</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredMyEvents
                    .slice(
                      (myEventsPage - 1) * ITEMS_PER_PAGE,
                      myEventsPage * ITEMS_PER_PAGE
                    )
                    .map((evt) => (
                      <EventListCard
                        key={evt.id}
                        event={evt}
                        variant="mine"
                        onViewDetails={openEventDetails}
                      />
                    ))}
                  {renderPagination(
                    filteredMyEvents.length,
                    myEventsPage,
                    setMyEventsPage
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4. MINHAS INSCRIÇÕES */}
          {activeView === OrganizerView.MINHAS_INSCRICOES && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
                  Minhas inscrições
                </h1>
                <p className="mt-0.5 text-sm text-neutral-700">
                  Acompanhe os eventos em que você está inscrito.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <SearchIcon className="w-4 h-4 text-[#08542A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={enrolledSearch}
                    onChange={(e) => {
                      setEnrolledSearch(e.target.value);
                      setEnrolledPage(1);
                    }}
                    placeholder='Buscar em "Minhas Inscrições"...'
                    className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:border-[#08542A]"
                  />
                </div>

                <div className="relative inline-flex items-center shrink-0">
                  <FilterIcon className="w-3.5 h-3.5 text-[#08542A] absolute left-3 pointer-events-none" />
                  <select
                    aria-label="Filtrar minhas inscrições por status"
                    value={enrolledStatus}
                    onChange={(e) => {
                      setEnrolledStatus(e.target.value);
                      setEnrolledPage(1);
                    }}
                    className="h-9 pl-8 pr-7 rounded-xl border border-[#0E6935]/60 bg-white text-xs font-semibold text-[#08542A] focus:outline-none focus:border-[#08542A]"
                  >
                    <option value="TODOS">Filtrar</option>
                    <option value="ATIVAS">Inscrições ativas</option>
                    <option value="CANCELADAS">Inscrições canceladas</option>
                    {Object.values(EventStatus).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredEnrolledEntries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#0E6935]/40 bg-white p-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-[#08542A]">
                    Você não possui inscrições correspondentes a esta busca.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateTo(OrganizerView.EXPLORAR)}
                    className="mt-2 h-9 px-5 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold"
                  >
                    Explorar eventos disponíveis
                  </button>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredEnrolledEntries
                    .slice(
                      (enrolledPage - 1) * ITEMS_PER_PAGE,
                      enrolledPage * ITEMS_PER_PAGE
                    )
                    .map(({ event: evt, registration }) => (
                      <EventListCard
                        key={registration.id}
                        event={evt}
                        variant="enrolled"
                        registrationStatus={registration.status}
                        enrolledSubEventIds={registration.subeventosSelecionados}
                        onViewDetails={openEventDetails}
                        onOpenOrganizer={openOrganizerModal}
                        onCancelEnrollment={(target) => setPendingCancelEvent(target)}
                        onReactivateEnrollment={() =>
                          void handleReactivateEnrollment(registration.id)
                        }
                        onCancelSubEvent={handleToggleSubEventEnrollment}
                      />
                    ))}
                  {renderPagination(
                    filteredEnrolledEntries.length,
                    enrolledPage,
                    setEnrolledPage
                  )}
                </div>
              )}
            </div>
          )}

          {/* 5. CERTIFICADOS */}
          {activeView === OrganizerView.CERTIFICADOS && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
                  Certificados
                </h1>
                <p className="mt-0.5 text-sm text-neutral-700">
                  Seus certificados de participação nos eventos.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <SearchIcon className="w-4 h-4 text-[#08542A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={certSearch}
                    onChange={(e) => {
                      setCertSearch(e.target.value);
                      setCertPage(1);
                    }}
                    placeholder='Buscar em "Certificados"...'
                    className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:border-[#08542A]"
                  />
                </div>

                <div className="relative inline-flex items-center shrink-0">
                  <FilterIcon className="w-3.5 h-3.5 text-[#08542A] absolute left-3 pointer-events-none" />
                  <select
                    aria-label="Ordenar certificados"
                    value={certSort}
                    onChange={(e) => setCertSort(e.target.value as 'recent' | 'hours')}
                    className="h-9 pl-8 pr-7 rounded-xl border border-[#0E6935]/60 bg-white text-xs font-semibold text-[#08542A] focus:outline-none focus:border-[#08542A]"
                  >
                    <option value="recent">Filtrar</option>
                    <option value="hours">Maior carga horária</option>
                  </select>
                </div>
              </div>

              {filteredCertificates.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#0E6935]/40 bg-white p-10 text-center">
                  <p className="text-sm font-semibold text-[#08542A]">
                    Nenhum certificado disponível no momento.
                  </p>
                  <p className="mt-1 text-xs text-neutral-600">
                    Os certificados são gerados automaticamente após o encerramento do
                    evento e confirmação de presença pelo organizador (RN015).
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredCertificates
                    .slice((certPage - 1) * ITEMS_PER_PAGE, certPage * ITEMS_PER_PAGE)
                    .map((cert) => (
                      <article
                        key={cert.id}
                        className="rounded-2xl bg-[#F7F8F7] border border-neutral-200/90 shadow-sm px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:shadow-md transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewCertificate(cert)}
                          className="flex items-center gap-4 min-w-0 text-left group"
                        >
                          <div className="w-14 h-14 rounded-2xl bg-[#044C23] flex items-center justify-center shrink-0 text-white shadow-xs">
                            <AwardIcon className="w-7 h-7" />
                          </div>
                          <div className="min-w-0">
                            <h2 className="text-base sm:text-lg font-bold text-[#08542A] group-hover:underline leading-snug">
                              {cert.eventoTitulo}
                            </h2>
                            <p className="mt-0.5 text-xs sm:text-sm text-[#08542A]/85 tabular-nums">
                              Emitido em {cert.dataEmissao} · Código {cert.codigoValidacao}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => void handleDownloadCertificate(cert)}
                            className="h-9 px-5 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                          >
                            <DownloadIcon className="w-4 h-4" />
                            <span>Baixar PDF</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  {renderPagination(filteredCertificates.length, certPage, setCertPage)}
                </div>
              )}
            </div>
          )}

          {/* 6. FREQUÊNCIAS */}
          {activeView === OrganizerView.FREQUENCIAS && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
                  Frequência
                </h1>
                <p className="mt-0.5 text-sm text-neutral-700">
                  {isParticipant
                    ? 'Eventos nos quais você possui inscrição confirmada.'
                    : 'Gerencie e baixe as listas oficiais de frequência em PDF dos seus eventos.'}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <SearchIcon className="w-4 h-4 text-[#08542A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={freqSearch}
                    onChange={(e) => {
                      setFreqSearch(e.target.value);
                      setFreqPage(1);
                    }}
                    placeholder={
                      isParticipant
                        ? 'Buscar em "Frequência"...'
                        : 'Buscar em "Meus Eventos"...'
                    }
                    className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:border-[#08542A]"
                  />
                </div>

                <div className="relative inline-flex items-center shrink-0">
                  <FilterIcon className="w-3.5 h-3.5 text-[#08542A] absolute left-3 pointer-events-none" />
                  <select
                    aria-label="Filtrar listas de frequência"
                    value={freqFilter}
                    onChange={(e) => {
                      setFreqFilter(
                        e.target.value as 'TODOS' | 'ENCERRADOS' | 'ATIVOS'
                      );
                      setFreqPage(1);
                    }}
                    className="h-9 pl-8 pr-7 rounded-xl border border-[#0E6935]/60 bg-white text-xs font-semibold text-[#08542A] focus:outline-none focus:border-[#08542A]"
                  >
                    <option value="TODOS">Filtrar</option>
                    <option value="ATIVOS">Eventos em aberto/andamento</option>
                    <option value="ENCERRADOS">Eventos encerrados</option>
                  </select>
                </div>
              </div>

              {filteredFrequencyEvents.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#0E6935]/40 bg-white p-10 text-center">
                  <p className="text-sm font-semibold text-[#08542A]">
                    Nenhuma lista de frequência encontrada.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredFrequencyEvents
                    .slice((freqPage - 1) * ITEMS_PER_PAGE, freqPage * ITEMS_PER_PAGE)
                    .map((evt) => {
                      const count =
                        evt.vagasOcupadas ??
                        evt.inscricoes.filter(
                          (i) => i.status === EnrollmentStatus.CONFIRMADA
                        ).length;

                      return (
                        <article
                          key={evt.id}
                          className="rounded-2xl bg-[#F7F8F7] border border-neutral-200/90 shadow-sm px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:shadow-md transition-all"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              isParticipant
                                ? openEventDetails(evt.id)
                                : openAttendancePage(evt)
                            }
                            className="flex items-center gap-4 min-w-0 text-left group"
                          >
                            <div className="w-14 h-14 rounded-2xl bg-[#044C23] flex items-center justify-center shrink-0 text-white shadow-xs">
                              <ClipboardIcon className="w-7 h-7" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-base sm:text-lg font-bold text-[#08542A] group-hover:underline leading-snug">
                                  Frequência de {evt.titulo}
                                </h2>
                                <StatusLabel status={evt.status} />
                              </div>
                              <p className="mt-0.5 text-xs sm:text-sm text-[#08542A]/85 tabular-nums">
                                {evt.local} · {count} inscrito(s)
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            {!isParticipant && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openAttendancePage(evt)}
                                  className="h-9 px-3.5 rounded-xl border border-[#0E6935]/55 bg-white text-xs font-semibold text-[#08542A] hover:bg-[#ECFDF3] transition-colors whitespace-nowrap"
                                >
                                  Gerenciar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadEventAttendancePdf(evt)}
                                  className="h-9 px-5 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                                >
                                  <DownloadIcon className="w-4 h-4" />
                                  <span>Baixar PDF</span>
                                </button>
                              </>
                            )}
                            {isParticipant && (
                              <button
                                type="button"
                                onClick={() => openEventDetails(evt.id)}
                                className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold transition-colors whitespace-nowrap shadow-xs"
                              >
                                Ver evento
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  {renderPagination(
                    filteredFrequencyEvents.length,
                    freqPage,
                    setFreqPage
                  )}
                </div>
              )}
            </div>
          )}

          {/* 7. GERENCIAR FREQUÊNCIA */}
          {!isParticipant &&
            activeView === OrganizerView.GERENCIAR_FREQUENCIA &&
            attendanceEvent && (
              <AttendanceManagerView
                key={attendanceEvent.id}
                event={attendanceEvent}
                onBack={() =>
                  navigateTo(
                    previousView === OrganizerView.GERENCIAR_FREQUENCIA
                      ? OrganizerView.FREQUENCIAS
                      : previousView
                  )
                }
                onAttendanceUpdated={() => void loadAllPortalData()}
                onNotify={notify}
              />
            )}

          {/* 8. CRIAR / EDITAR EVENTO */}
          {!isParticipant &&
            (activeView === OrganizerView.CRIAR_EVENTO ||
              activeView === OrganizerView.EDITAR_EVENTO) && (
              <EventFormView
                key={`${activeView}-${editingEvent?.id ?? 'new'}`}
                mode={activeView === OrganizerView.EDITAR_EVENTO ? 'edit' : 'create'}
                initialEvent={
                  activeView === OrganizerView.EDITAR_EVENTO ? editingEvent : null
                }
                currentUser={user}
                isSubmitting={isMutating}
                submitError={formSubmitError}
                onSubmit={handleSubmitEventForm}
                onCancel={() => navigateTo(previousView)}
              />
            )}

          {/* 9. DETALHES DO EVENTO */}
          {activeView === OrganizerView.DETALHES_EVENTO && selectedEvent && (
            <EventDetailsView
              event={selectedEvent}
              currentUser={user}
              myRegistration={registrationsByEventId.get(selectedEvent.id) ?? null}
              isLoadingDetails={loadingDetails}
              isMutating={isMutating}
              onBack={() => navigateTo(previousView)}
              onOpenOrganizerProfile={openOrganizerModal}
              onEditEvent={openEditEvent}
              onCancelEvent={handleCancelOwnedEvent}
              onDeleteEvent={handleDeleteOwnedEvent}
              onOpenAttendance={openAttendancePage}
              onEnroll={handleEnrollInEvent}
              onCancelEnrollment={handleCancelEnrollment}
              onReactivateEnrollment={handleReactivateEnrollment}
              onToggleSubEventEnrollment={handleToggleSubEventEnrollment}
              onAddSubEvent={handleAddSubEvent}
              onUpdateSubEvent={handleUpdateSubEvent}
              onCancelSubEvent={handleCancelSubEvent}
              onDeleteSubEvent={handleDeleteSubEvent}
              onAddSession={handleAddSession}
              onUpdateSession={handleUpdateSession}
              onDeleteSession={handleDeleteSession}
            />
          )}

          {/* 10. MEU PERFIL */}
          {activeView === OrganizerView.MEU_PERFIL && (
            <OrganizerProfileView
              user={user}
              onUserUpdated={onUpdateUser}
              onNotify={notify}
            />
          )}

          {/* 11. CONFIGURAÇÕES */}
          {activeView === OrganizerView.CONFIGURACOES && (
            <OrganizerSettingsView
              user={user}
              onUserUpdated={onUpdateUser}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {previewCertificate && (
        <CertificatePreviewModal
          certificate={previewCertificate}
          onClose={() => setPreviewCertificate(null)}
          onDownloaded={() => notify('Certificado baixado com sucesso.', 'success')}
        />
      )}

      {publicOrganizer && (
        <OrganizerProfileModal
          organizerName={publicOrganizer.name}
          organizerEmail={publicOrganizer.email}
          organizerArea={publicOrganizer.area}
          organizerBio={publicOrganizer.bio}
          organizerPhotoUrl={publicOrganizer.photoUrl}
          eventsByOrganizer={events.filter(
            (e) => e.organizadorId === publicOrganizer.id
          )}
          onClose={() => setPublicOrganizer(null)}
          onSelectEvent={openEventDetails}
        />
      )}

      <ConfirmModal
        open={Boolean(pendingCancelEvent)}
        title="Deseja cancelar sua inscrição?"
        description={
          pendingCancelEvent
            ? `Sua vaga em "${pendingCancelEvent.titulo}" será liberada para outros participantes.`
            : undefined
        }
        onCancel={() => setPendingCancelEvent(null)}
        onConfirm={() => {
          if (pendingCancelEvent) {
            const id = pendingCancelEvent.id;
            setPendingCancelEvent(null);
            void handleCancelEnrollment(id);
          }
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-16 right-4 z-50 max-w-sm rounded-xl border px-4 py-3 shadow-lg flex items-start gap-2.5 text-xs sm:text-sm ${
            toast.tone === 'success'
              ? 'bg-[#ECFDF3] border-[#29B864] text-[#044C23]'
              : toast.tone === 'error'
                ? 'bg-red-50 border-red-300 text-[#9E0B0F]'
                : 'bg-white border-neutral-300 text-neutral-900'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-[#29B864]" />
          ) : toast.tone === 'error' ? (
            <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-[#9E0B0F]" />
          ) : (
            <InfoIcon className="w-4 h-4 shrink-0 mt-0.5 text-[#08542A]" />
          )}
          <span className="flex-1 leading-snug font-medium">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dispensar aviso"
            className="text-current/70 hover:text-current shrink-0"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
