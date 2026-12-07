import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircleIcon,
  AwardIcon,
  BadgeCheckIcon,
  CalendarIcon,
  CheckCircleIcon,
  CheckSquareIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClipboardIcon,
  ClockIcon,
  CloseIcon,
  DownloadIcon,
  EditIcon,
  FileTextIcon,
  FilterIcon,
  HomeIcon,
  IdCardIcon,
  InfoIcon,
  LockIcon,
  LogOutIcon,
  MailIcon,
  MapPinIcon,
  MenuIcon,
  MoreVerticalIcon,
  PlusCircleIcon,
  RefreshIcon,
  SearchIcon,
  SettingsIcon,
  ShieldIcon,
  SpinnerIcon,
  TrashIcon,
  UserCheckIcon,
  UserIcon,
  UsersIcon,
} from '../NativeIcons';
import { SisaSidebarLogo } from '../SisaLogo';
import { CertificateValidationModal } from '../CertificateValidationModal';
import {
  AccessProfile,
  AccountStatus,
  ApiUserRole,
  OrganizerRequest,
  UserAccount,
} from '../../types/auth';
import {
  AdminDashboardMetrics,
  AdminView,
  AuditLogEntry,
  EnrollmentStatus,
  EventStatus,
  OrganizerView,
  ScientificEvent,
} from '../../types/events';
import {
  ApiError,
  adminApi,
  eventsApi,
  registrationsApi,
  triggerBlobDownload,
} from '../../api';
import {
  formatDateBR,
  formatDateTimeBR,
  formatEventSchedule,
  formatWorkloadFromMinutes,
} from '../../api/mappers';
import { EventCoverArt, OrganizerAvatar, StatusLabel } from '../organizer/EventCoverArt';
import { ConfirmModal } from '../organizer/ConfirmModal';
import { OrganizerSettingsView } from '../organizer/ProfileAndSettingsViews';
import { OrganizerPortal } from '../organizer/OrganizerPortal';

interface AdminPortalProps {
  user: UserAccount;
  initialView?: AdminView;
  initialOrganizerView?: OrganizerView | null;
  initialUserId?: string | null;
  initialEventId?: string | null;
  onUpdateAuthenticatedUser: (updatedUser: UserAccount) => void;
  onRefreshAuthenticatedProfile: () => Promise<void>;
  onLogout: () => Promise<void> | void;
}

interface ToastState {
  message: string;
  tone: 'success' | 'error' | 'info';
}

const DEFAULT_PAGE_SIZE = 10;

function getGreetingByHour(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function getProfileLabel(perfil: AccessProfile): string {
  if (perfil === AccessProfile.ADMINISTRADOR) return 'Administrador';
  if (perfil === AccessProfile.ORGANIZADOR) return 'Organizador';
  return 'Participante';
}

const MonitorIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect width="20" height="14" x="2" y="3" rx="2" />
    <line x1="8" x2="16" y1="21" y2="21" />
    <line x1="12" x2="12" y1="17" y2="21" />
  </svg>
);

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  user,
  initialView = AdminView.INICIO,
  initialOrganizerView = null,
  initialUserId = null,
  initialEventId = null,
  onUpdateAuthenticatedUser,
  onRefreshAuthenticatedProfile,
  onLogout,
}) => {
  const [activeView, setActiveView] = useState<AdminView>(initialView);
  const [activeOrganizerView, setActiveOrganizerView] = useState<OrganizerView | null>(
    initialOrganizerView ?? null
  );
  const [previousView, setPreviousView] = useState<AdminView>(AdminView.INICIO);

  // Dados da API
  const [dashboard, setDashboard] = useState<AdminDashboardMetrics | null>(null);
  const [pendingRequests, setPendingRequests] = useState<OrganizerRequest[]>([]);
  const [pendingRequestsTotal, setPendingRequestsTotal] = useState<number>(0);

  const [events, setEvents] = useState<ScientificEvent[]>([]);

  const handleEventsSynced = useCallback((updated: ScientificEvent[]) => {
    setEvents(updated);
  }, []);

  const [eventsTotal, setEventsTotal] = useState<number>(0);
  const [eventsPageSize, setEventsPageSize] = useState<number>(DEFAULT_PAGE_SIZE);

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [usersTotal, setUsersTotal] = useState<number>(0);
  const [usersPageSize, setUsersPageSize] = useState<number>(DEFAULT_PAGE_SIZE);

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditTotal, setAuditTotal] = useState<number>(0);
  const [auditPageSize, setAuditPageSize] = useState<number>(DEFAULT_PAGE_SIZE);

  // Seleções de detalhes
  const [selectedUserId, setSelectedUserId] = useState<string | null>(initialUserId);
  const [selectedProfileUser, setSelectedProfileUser] = useState<UserAccount | null>(null);
  const [selectedProfileRequest, setSelectedProfileRequest] =
    useState<OrganizerRequest | null>(null);

  const [selectedEventId, setSelectedEventId] = useState<string | null>(initialEventId);
  const [selectedEventDetail, setSelectedEventDetail] =
    useState<ScientificEvent | null>(null);

  const [organizerSelectedEventId, setOrganizerSelectedEventId] = useState<string | null>(
    initialEventId
  );
  const [organizerEditingEventId, setOrganizerEditingEventId] = useState<string | null>(
    null
  );
  const [organizerPortalSyncKey, setOrganizerPortalSyncKey] = useState<number>(0);

  // UI e filtros
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [globalSearch, setGlobalSearch] = useState<string>('');

  const [eventSearch, setEventSearch] = useState<string>('');
  const [eventStatusFilter, setEventStatusFilter] = useState<string>('TODOS');
  const [includeDeletedEvents, setIncludeDeletedEvents] = useState<boolean>(true);
  const [eventsPage, setEventsPage] = useState<number>(1);

  const [userSearch, setUserSearch] = useState<string>('');
  const [userFilter, setUserFilter] = useState<string>('TODOS');
  const [usersPage, setUsersPage] = useState<number>(1);
  const [openActionMenuUserId, setOpenActionMenuUserId] = useState<string | null>(null);

  const [auditSearch, setAuditSearch] = useState<string>('');
  const [auditPage, setAuditPage] = useState<number>(1);

  // Estados de carregamento / erro
  const [loadingDashboard, setLoadingDashboard] = useState<boolean>(false);
  const [loadingEvents, setLoadingEvents] = useState<boolean>(false);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(false);
  const [loadingAudit, setLoadingAudit] = useState<boolean>(false);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [viewError, setViewError] = useState<string | null>(null);

  // Modais
  const [pendingRejectRequest, setPendingRejectRequest] =
    useState<OrganizerRequest | null>(null);
  const [rejectJustification, setRejectJustification] = useState<string>('');

  const [pendingToggleUserStatus, setPendingToggleUserStatus] =
    useState<UserAccount | null>(null);
  const [pendingRevokeOrganizerUser, setPendingRevokeOrganizerUser] =
    useState<UserAccount | null>(null);
  const [roleModalUser, setRoleModalUser] = useState<UserAccount | null>(null);
  const [selectedNextRole, setSelectedNextRole] = useState<ApiUserRole>('participant');
  const [organizerSiape, setOrganizerSiape] = useState<string>('');
  const [organizerInstitutionalEmail, setOrganizerInstitutionalEmail] =
    useState<string>('');

  const [pendingCancelEvent, setPendingCancelEvent] = useState<ScientificEvent | null>(
    null
  );
  const [cancelEventReason, setCancelEventReason] = useState<string>('');
  const [pendingDeleteEvent, setPendingDeleteEvent] = useState<ScientificEvent | null>(
    null
  );

  const [reassignModalEvent, setReassignModalEvent] = useState<ScientificEvent | null>(
    null
  );
  const [organizerCandidates, setOrganizerCandidates] = useState<UserAccount[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState<boolean>(false);
  const [selectedNewOrganizerId, setSelectedNewOrganizerId] = useState<string>('');

  const [selectedAuditDetail, setSelectedAuditDetail] = useState<AuditLogEntry | null>(
    null
  );
  const [loadingAuditDetail, setLoadingAuditDetail] = useState<boolean>(false);
  const [validationModalOpen, setValidationModalOpen] = useState<boolean>(false);

  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'success') => {
      setToast({ message, tone });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Carrega Dashboard + Solicitações Pendentes
  useEffect(() => {
    if (activeOrganizerView !== null || activeView !== AdminView.INICIO) return;
    const controller = new AbortController();

    const loadHomeData = async () => {
      setLoadingDashboard(true);
      setViewError(null);
      try {
        const [dashData, reqData] = await Promise.all([
          adminApi.getDashboard(controller.signal),
          adminApi.listOrganizerRequests(
            { status: 'pending', page: 1 },
            controller.signal
          ),
        ]);
        if (controller.signal.aborted) return;
        setDashboard(dashData);
        setPendingRequests(reqData.results);
        setPendingRequestsTotal(reqData.count);
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setViewError(
          err instanceof ApiError
            ? err.message
            : 'Não foi possível carregar o painel administrativo.'
        );
      } finally {
        if (!controller.signal.aborted) setLoadingDashboard(false);
      }
    };

    void loadHomeData();
    return () => controller.abort();
  }, [activeView, activeOrganizerView, refreshTick]);

  // Carrega Eventos (Admin)
  useEffect(() => {
    if (activeOrganizerView !== null || activeView !== AdminView.EVENTOS) return;
    const controller = new AbortController();

    const loadEventsList = async () => {
      setLoadingEvents(true);
      setViewError(null);
      try {
        const resp = await eventsApi.listEvents(
          {
            incluir_excluidos: includeDeletedEvents,
            page: eventsPage,
            search: eventSearch.trim() || undefined,
          },
          controller.signal
        );
        if (controller.signal.aborted) return;
        setEvents(resp.results);
        setEventsTotal(resp.count);
        if (resp.results.length > 0 && resp.next) {
          setEventsPageSize(resp.results.length);
        }
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setViewError(
          err instanceof ApiError
            ? err.message
            : 'Não foi possível carregar os eventos da plataforma.'
        );
      } finally {
        if (!controller.signal.aborted) setLoadingEvents(false);
      }
    };

    void loadEventsList();
    return () => controller.abort();
  }, [
    activeView,
    activeOrganizerView,
    eventsPage,
    eventSearch,
    includeDeletedEvents,
    refreshTick,
  ]);

  // Carrega Usuários ou Solicitações Pendentes (AdminView.USUARIOS)
  useEffect(() => {
    if (activeOrganizerView !== null || activeView !== AdminView.USUARIOS) return;
    const controller = new AbortController();

    const loadUsersOrRequests = async () => {
      setLoadingUsers(true);
      setViewError(null);
      try {
        if (userFilter === 'PENDENTES') {
          const reqResp = await adminApi.listOrganizerRequests(
            { status: 'pending', page: usersPage },
            controller.signal
          );
          if (controller.signal.aborted) return;
          setPendingRequests(reqResp.results);
          setPendingRequestsTotal(reqResp.count);
          if (reqResp.results.length > 0 && reqResp.next) {
            setUsersPageSize(reqResp.results.length);
          }
        } else {
          let roleParam: string | undefined;
          let isActiveParam: boolean | undefined;

          if (userFilter === 'ORGANIZADOR') roleParam = 'organizer';
          if (userFilter === 'PARTICIPANTE') roleParam = 'participant';
          if (userFilter === 'ADMINISTRADOR') roleParam = 'admin';
          if (userFilter === 'ATIVO') isActiveParam = true;
          if (userFilter === 'INATIVO') isActiveParam = false;

          const [usersResp, reqResp] = await Promise.all([
            adminApi.listUsers(
              {
                page: usersPage,
                search: userSearch.trim() || undefined,
                role: roleParam,
                is_active: isActiveParam,
              },
              controller.signal
            ),
            adminApi
              .listOrganizerRequests({ status: 'pending', page: 1 }, controller.signal)
              .catch(() => null),
          ]);

          if (controller.signal.aborted) return;
          setUsers(usersResp.results);
          setUsersTotal(usersResp.count);
          if (usersResp.results.length > 0 && usersResp.next) {
            setUsersPageSize(usersResp.results.length);
          }
          if (reqResp) {
            setPendingRequests(reqResp.results);
            setPendingRequestsTotal(reqResp.count);
          }
        }
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setViewError(
          err instanceof ApiError
            ? err.message
            : 'Não foi possível carregar os usuários cadastrados.'
        );
      } finally {
        if (!controller.signal.aborted) setLoadingUsers(false);
      }
    };

    void loadUsersOrRequests();
    return () => controller.abort();
  }, [activeView, activeOrganizerView, usersPage, userSearch, userFilter, refreshTick]);

  // Carrega Registros de Auditoria
  useEffect(() => {
    if (activeOrganizerView !== null || activeView !== AdminView.AUDITORIA) return;
    const controller = new AbortController();

    const loadAudit = async () => {
      setLoadingAudit(true);
      setViewError(null);
      try {
        const resp = await adminApi.listAuditLogs(
          { page: auditPage, search: auditSearch.trim() || undefined },
          controller.signal
        );
        if (controller.signal.aborted) return;
        setAuditLogs(resp.results);
        setAuditTotal(resp.count);
        if (resp.results.length > 0 && resp.next) {
          setAuditPageSize(resp.results.length);
        }
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setViewError(
          err instanceof ApiError
            ? err.message
            : 'Não foi possível carregar os registros de auditoria.'
        );
      } finally {
        if (!controller.signal.aborted) setLoadingAudit(false);
      }
    };

    void loadAudit();
    return () => controller.abort();
  }, [activeView, activeOrganizerView, auditPage, auditSearch, refreshTick]);

  // Carrega detalhes de um usuário específico
  useEffect(() => {
    if (
      activeOrganizerView !== null ||
      activeView !== AdminView.PERFIL_USUARIO ||
      !selectedUserId
    ) {
      return;
    }
    const controller = new AbortController();

    const loadProfileDetail = async () => {
      setLoadingDetail(true);
      setViewError(null);
      try {
        const [userDetail, reqList] = await Promise.all([
          adminApi.getUser(selectedUserId, controller.signal),
          adminApi
            .listOrganizerRequests({ status: 'pending', page: 1 }, controller.signal)
            .catch(() => null),
        ]);
        if (controller.signal.aborted) return;
        const matchedReq =
          reqList?.results.find((r) => r.userId === userDetail.id) ?? null;
        setSelectedProfileUser({
          ...userDetail,
          solicitacaoOrganizadorPendente:
            userDetail.solicitacaoOrganizadorPendente || Boolean(matchedReq),
        });
        setSelectedProfileRequest(matchedReq);
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setViewError(
          err instanceof ApiError
            ? err.message
            : 'Não foi possível carregar os detalhes deste usuário.'
        );
      } finally {
        if (!controller.signal.aborted) setLoadingDetail(false);
      }
    };

    void loadProfileDetail();
    return () => controller.abort();
  }, [activeView, activeOrganizerView, selectedUserId, refreshTick]);

  // Carrega detalhes completos do evento selecionado (Admin)
  useEffect(() => {
    if (
      activeOrganizerView !== null ||
      activeView !== AdminView.DETALHES_EVENTO ||
      !selectedEventId
    ) {
      return;
    }
    const controller = new AbortController();

    const loadEventDetail = async () => {
      setLoadingDetail(true);
      setViewError(null);
      try {
        const [eventData, activitiesResp, sessionsResp, regsResp] = await Promise.all([
          eventsApi.getEvent(selectedEventId, controller.signal),
          eventsApi
            .listActivities({ event: selectedEventId }, controller.signal)
            .catch(() => null),
          eventsApi
            .listEventSessions({ event: selectedEventId }, controller.signal)
            .catch(() => null),
          registrationsApi
            .listRegistrations({ event: selectedEventId }, controller.signal)
            .catch(() => null),
        ]);
        if (controller.signal.aborted) return;

        setSelectedEventDetail({
          ...eventData,
          subeventos: activitiesResp ? activitiesResp.results : eventData.subeventos,
          sessoes: sessionsResp ? sessionsResp.results : eventData.sessoes,
          inscricoes: regsResp ? regsResp.results : eventData.inscricoes,
        });
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setViewError(
          err instanceof ApiError
            ? err.message
            : 'Não foi possível carregar os detalhes do evento.'
        );
      } finally {
        if (!controller.signal.aborted) setLoadingDetail(false);
      }
    };

    void loadEventDetail();
    return () => controller.abort();
  }, [activeView, activeOrganizerView, selectedEventId, refreshTick]);

  const navigateTo = (view: AdminView) => {
    setOpenActionMenuUserId(null);
    setActiveOrganizerView(null);
    setViewError(null);
    setActiveView(view);
    setMobileMenuOpen(false);
    setRefreshTick((t) => t + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToOrganizer = (
    view: OrganizerView,
    options?: { eventId?: string | null; editEventId?: string | null }
  ) => {
    setOpenActionMenuUserId(null);
    if (options?.eventId !== undefined) {
      setOrganizerSelectedEventId(options.eventId);
    }
    if (options?.editEventId !== undefined) {
      setOrganizerEditingEventId(options.editEventId);
    } else if (view !== OrganizerView.EDITAR_EVENTO) {
      setOrganizerEditingEventId(null);
    }
    setActiveOrganizerView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openUserProfile = (targetId: string, requestObj?: OrganizerRequest | null) => {
    setOpenActionMenuUserId(null);
    if (activeView !== AdminView.PERFIL_USUARIO) {
      setPreviousView(activeView);
    }
    setSelectedUserId(targetId);
    setSelectedProfileRequest(requestObj ?? null);
    setSelectedProfileUser(null);
    navigateTo(AdminView.PERFIL_USUARIO);
  };

  const openEventDetails = (eventId: string) => {
    if (activeView !== AdminView.DETALHES_EVENTO) {
      setPreviousView(activeView);
    }
    setSelectedEventId(eventId);
    setSelectedEventDetail(null);
    navigateTo(AdminView.DETALHES_EVENTO);
  };

  // --- AÇÕES ADMINISTRATIVAS VIA API ---
  const handleApproveRequest = async (req: OrganizerRequest) => {
    setIsMutating(true);

    try {
      await adminApi.approveOrganizerRequest(req.id);

      // Remove imediatamente a solicitação da lista visual.
      setPendingRequests((current) =>
        current.filter((item) => item.id !== req.id)
      );

      setPendingRequestsTotal((current) => Math.max(0, current - 1));

      notify(
        `${req.userName} aprovado(a) como Organizador no SiSA.`,
        'success'
      );

      if (activeView === AdminView.PERFIL_USUARIO) {
        navigateTo(previousView);
      } else {
        setRefreshTick((t) => t + 1);
      }

      if (req.userId === user.id) {
        await onRefreshAuthenticatedProfile();
      }
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível aprovar a solicitação.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };
  
  const handleConfirmRejectRequest = async () => {
    if (!pendingRejectRequest) return;

    const req = pendingRejectRequest;
    setIsMutating(true);

    try {
      await adminApi.rejectOrganizerRequest(req.id, rejectJustification);

      // Remove a solicitação da lista visual.
      setPendingRequests((current) =>
        current.filter((item) => item.id !== req.id)
      );

      setPendingRequestsTotal((current) => Math.max(0, current - 1));

      setPendingRejectRequest(null);
      setRejectJustification('');

      notify(
        `Solicitação de ${req.userName} recusada. Usuário permanece como Participante.`,
        'info'
      );

      if (activeView === AdminView.PERFIL_USUARIO) {
        navigateTo(previousView);
      } else {
        setRefreshTick((t) => t + 1);
      }
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível recusar a solicitação.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmToggleUserStatus = async () => {
    if (!pendingToggleUserStatus) return;
    const target = pendingToggleUserStatus;
    setIsMutating(true);
    try {
      const updated =
        target.status === AccountStatus.ATIVO
          ? await adminApi.deactivateUser(target.id)
          : await adminApi.activateUser(target.id);
      setPendingToggleUserStatus(null);
      if (selectedProfileUser?.id === updated.id) {
        setSelectedProfileUser(updated);
      }
      notify(
        updated.status === AccountStatus.INATIVO
          ? `Conta de ${target.nome} inativada com sucesso.`
          : `Conta de ${target.nome} reativada com sucesso.`,
        updated.status === AccountStatus.INATIVO ? 'info' : 'success'
      );
      setRefreshTick((t) => t + 1);
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível alterar o status da conta.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmRevokeOrganizer = async () => {
    if (!pendingRevokeOrganizerUser) return;
    const target = pendingRevokeOrganizerUser;
    setIsMutating(true);
    try {
      const updated = await adminApi.revokeOrganizerRole(target.id);
      setPendingRevokeOrganizerUser(null);
      if (selectedProfileUser?.id === updated.id) {
        setSelectedProfileUser(updated);
      }
      notify(
        `Perfil organizador de ${target.nome} revogado. Usuário definido como Participante.`,
        'info'
      );
      setRefreshTick((t) => t + 1);
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível revogar o perfil de organizador.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmChangeRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleModalUser) return;

    const organizerData =
      selectedNextRole === 'organizer'
        ? {
            siape: organizerSiape.trim(),
            institutional_email: organizerInstitutionalEmail.trim().toLowerCase(),
          }
        : undefined;

    if (
      selectedNextRole === 'organizer' &&
      (!organizerData?.siape || !organizerData.institutional_email)
    ) {
      notify('Informe o SIAPE e o e-mail institucional para definir o perfil de Organizador.', 'error');
      return;
    }

    setIsMutating(true);
    try {
      const updated = await adminApi.changeUserRole(
        roleModalUser.id,
        selectedNextRole,
        organizerData
      );
      setRoleModalUser(null);
      if (selectedProfileUser?.id === updated.id) {
        setSelectedProfileUser(updated);
      }
      notify(
        `Perfil de ${roleModalUser.nome} alterado para ${getProfileLabel(updated.perfil)}.`,
        'success'
      );
      setRefreshTick((t) => t + 1);
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível alterar o perfil do usuário.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmCancelEvent = async () => {
    if (!pendingCancelEvent) return;
    const target = pendingCancelEvent;
    setIsMutating(true);
    try {
      const updated = await eventsApi.cancelEvent(target.id, cancelEventReason);
      setPendingCancelEvent(null);
      setCancelEventReason('');
      setOrganizerPortalSyncKey((k) => k + 1);
      if (selectedEventDetail?.id === updated.id) {
        setSelectedEventDetail({ ...selectedEventDetail, status: updated.status });
      }
      notify(`Evento "${target.titulo}" cancelado na plataforma.`, 'info');
      setRefreshTick((t) => t + 1);
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível cancelar o evento.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmDeleteEvent = async () => {
    if (!pendingDeleteEvent) return;
    const target = pendingDeleteEvent;
    setIsMutating(true);
    try {
      await eventsApi.deleteEvent(target.id);
      setPendingDeleteEvent(null);
      setOrganizerPortalSyncKey((k) => k + 1);
      notify(`Evento "${target.titulo}" marcado como excluído (soft delete).`, 'info');
      if (activeView === AdminView.DETALHES_EVENTO) {
        navigateTo(AdminView.EVENTOS);
      } else {
        setRefreshTick((t) => t + 1);
      }
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível excluir o evento.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const openReassignOrganizerModal = async (evt: ScientificEvent) => {
    setReassignModalEvent(evt);
    setSelectedNewOrganizerId(evt.organizadorId || '');
    setLoadingCandidates(true);
    try {
      const [orgsResp, adminsResp] = await Promise.all([
        adminApi.listUsers({ role: 'organizer', is_active: true, page: 1 }),
        adminApi.listUsers({ role: 'admin', is_active: true, page: 1 }),
      ]);
      const combined = [...orgsResp.results, ...adminsResp.results];
      const uniqueMap = new Map<string, UserAccount>();
      combined.forEach((item) => uniqueMap.set(item.id, item));
      setOrganizerCandidates(Array.from(uniqueMap.values()));
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível carregar a lista de organizadores ativos.',
        'error'
      );
    } finally {
      setLoadingCandidates(false);
    }
  };

  const handleConfirmReassignOrganizer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reassignModalEvent || !selectedNewOrganizerId) return;
    setIsMutating(true);
    try {
      const updated = await adminApi.reassignEventOrganizer(
        reassignModalEvent.id,
        selectedNewOrganizerId
      );
      setReassignModalEvent(null);
      setOrganizerPortalSyncKey((k) => k + 1);
      if (selectedEventDetail?.id === updated.id) {
        setSelectedEventDetail((prev) =>
          prev
            ? {
                ...prev,
                organizadorId: updated.organizadorId,
                organizadorNome: updated.organizadorNome,
                organizadorEmail: updated.organizadorEmail,
              }
            : updated
        );
      }
      notify('Responsável pelo evento alterado com sucesso.', 'success');
      setRefreshTick((t) => t + 1);
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível alterar o responsável pelo evento.',
        'error'
      );
    } finally {
      setIsMutating(false);
    }
  };

  const handleDownloadEventsPdf = async () => {
    setDownloadingPdf(true);
    try {
      const { blob, filename } = await adminApi.downloadEventsReportPdf();
      triggerBlobDownload(blob, filename);
      notify('Relatório geral de eventos (PDF) gerado com sucesso.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível gerar o relatório de eventos em PDF.',
        'error'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadEventDetailPdf = async (evt: ScientificEvent) => {
    setDownloadingPdf(true);
    try {
      const { blob, filename } = await adminApi.downloadEventDetailReportPdf(evt.id);
      triggerBlobDownload(blob, filename);
      notify(`Relatório PDF de "${evt.titulo}" baixado com sucesso.`, 'success');
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível gerar o relatório PDF do evento.',
        'error'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadParticipantsPdf = async () => {
    setDownloadingPdf(true);
    try {
      let roleParam: string | undefined;
      let isActiveParam: boolean | undefined;
      if (userFilter === 'ORGANIZADOR') roleParam = 'organizer';
      if (userFilter === 'PARTICIPANTE') roleParam = 'participant';
      if (userFilter === 'ADMINISTRADOR') roleParam = 'admin';
      if (userFilter === 'ATIVO') isActiveParam = true;
      if (userFilter === 'INATIVO') isActiveParam = false;

      const { blob, filename } = await adminApi.downloadParticipantsReportPdf({
        role: roleParam,
        is_active: isActiveParam,
      });
      triggerBlobDownload(blob, filename);
      notify('Relatório de participantes/usuários (PDF) gerado com sucesso.', 'success');
    } catch (err) {
      notify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível gerar o relatório de usuários em PDF.',
        'error'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleOpenAuditDetail = async (entry: AuditLogEntry) => {
    setSelectedAuditDetail(entry);
    setLoadingAuditDetail(true);
    try {
      const fullEntry = await adminApi.getAuditLog(entry.id);
      setSelectedAuditDetail(fullEntry);
    } catch {
      // Mantém resumo já carregado caso detalhe falhe
    } finally {
      setLoadingAuditDetail(false);
    }
  };

  // --- FILTROS DERIVADOS NA PÁGINA ---
  const displayedEvents = useMemo(() => {
    if (eventStatusFilter === 'TODOS') return events;
    return events.filter((evt) => evt.status === eventStatusFilter);
  }, [events, eventStatusFilter]);

  const pendingRequestByUserId = useMemo(() => {
    const map = new Map<string, OrganizerRequest>();
    pendingRequests.forEach((req) => {
      if (req.userId) map.set(req.userId, req);
    });
    return map;
  }, [pendingRequests]);

  const primaryNav = [
    { id: AdminView.INICIO, label: 'Início', icon: MonitorIcon },
    { id: AdminView.EVENTOS, label: 'Eventos', icon: ShieldIcon },
    { id: AdminView.USUARIOS, label: 'Usuários', icon: UsersIcon },
    { id: AdminView.AUDITORIA, label: 'Auditoria', icon: FileTextIcon },
  ];

  const organizerNav = [
    { id: OrganizerView.INICIO, label: 'Explorar início', icon: HomeIcon },
    { id: OrganizerView.MEUS_EVENTOS, label: 'Meus eventos', icon: CalendarIcon },
    {
      id: OrganizerView.MINHAS_INSCRICOES,
      label: 'Minhas inscrições',
      icon: CheckSquareIcon,
    },
    { id: OrganizerView.CERTIFICADOS, label: 'Certificados', icon: AwardIcon },
    { id: OrganizerView.FREQUENCIAS, label: 'Frequências', icon: ClipboardIcon },
  ];

  const isNavItemActive = (id: AdminView): boolean => {
    if (activeOrganizerView !== null) return false;
    if (activeView === id) return true;
    if (id === AdminView.EVENTOS && activeView === AdminView.DETALHES_EVENTO) return true;
    if (id === AdminView.USUARIOS && activeView === AdminView.PERFIL_USUARIO) return true;
    return false;
  };

  const isOrganizerNavActive = (id: OrganizerView): boolean => {
    if (!activeOrganizerView) return false;
    if (activeOrganizerView === id) return true;
    if (
      id === OrganizerView.INICIO &&
      (activeOrganizerView === OrganizerView.EXPLORAR ||
        activeOrganizerView === OrganizerView.DETALHES_EVENTO)
    ) {
      return true;
    }
    if (
      id === OrganizerView.MEUS_EVENTOS &&
      (activeOrganizerView === OrganizerView.CRIAR_EVENTO ||
        activeOrganizerView === OrganizerView.EDITAR_EVENTO)
    ) {
      return true;
    }
    if (
      id === OrganizerView.FREQUENCIAS &&
      activeOrganizerView === OrganizerView.GERENCIAR_FREQUENCIA
    ) {
      return true;
    }
    return false;
  };

  const renderServerPagination = (
    totalItems: number,
    perPage: number,
    currentPage: number,
    onPageChange: (page: number) => void
  ) => {
    const safePerPage = Math.max(1, perPage);
    const totalPages = Math.max(1, Math.ceil(totalItems / safePerPage));
    if (totalPages <= 1) return null;

    const maxButtons = 7;
    const pages: number[] = [];
    const start = Math.max(1, currentPage - 3);
    const end = Math.min(totalPages, start + maxButtons - 1);
    for (let p = start; p <= end; p += 1) {
      pages.push(p);
    }

    return (
      <nav
        aria-label="Paginação"
        className="pt-4 flex items-center justify-between gap-3 flex-wrap"
      >
        <span className="text-xs text-neutral-600 tabular-nums">
          Página {currentPage} de {totalPages} ({totalItems} registros)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
            aria-label="Página anterior"
            className="w-7 h-7 rounded-md text-xs font-bold text-[#08542A] hover:bg-[#ECFDF3] disabled:opacity-40 flex items-center justify-center"
          >
            <ChevronLeftIcon className="w-4 h-4" />
          </button>
          {pages.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              aria-current={p === currentPage ? 'page' : undefined}
              className={`w-7 h-7 rounded-md text-xs font-bold tabular-nums transition-colors ${
                p === currentPage
                  ? 'bg-[#29B864] text-white'
                  : 'text-[#08542A] hover:bg-[#ECFDF3]'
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
            className="w-7 h-7 rounded-md text-xs font-bold text-[#08542A] hover:bg-[#ECFDF3] disabled:opacity-40 flex items-center justify-center"
          >
            <ChevronRightIcon className="w-4 h-4" />
          </button>
        </div>
      </nav>
    );
  };

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col h-full bg-white border-r border-neutral-200 select-none">
      <div className="h-16 flex items-center justify-between px-4 border-b border-[#0E6935]/45 shrink-0">
        <button
          type="button"
          onClick={() => navigateTo(AdminView.INICIO)}
          aria-label="Ir para o início do Administrador"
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
        aria-label="Menu do administrador e organizador"
        className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5"
      >
        <p className="px-3.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#08542A]/65">
          Administração
        </p>
        {primaryNav.map((item) => {
          const Icon = item.icon;
          const active = isNavItemActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-xl transition-colors text-sm ${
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

        <p className="px-3.5 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#08542A]/65">
          Organizador
        </p>
        {organizerNav.map((item) => {
          const Icon = item.icon;
          const active = isOrganizerNavActive(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToOrganizer(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-xl transition-colors text-sm ${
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

        <div className="py-2.5">
          <div className="h-[1px] bg-[#0E6935]/40 mx-1" />
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setValidationModalOpen(true);
          }}
          className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl transition-colors text-sm text-[#08542A] hover:bg-[#EEF4F0] font-medium"
        >
          <BadgeCheckIcon className="w-4 h-4 shrink-0" />
          <span className="truncate">Validar certificado</span>
        </button>

        <button
          type="button"
          onClick={() => navigateToOrganizer(OrganizerView.MEU_PERFIL)}
          className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-xl transition-colors text-sm ${
            activeOrganizerView === OrganizerView.MEU_PERFIL
              ? 'bg-[#D6E2DC] text-[#08542A] font-bold shadow-2xs'
              : 'text-[#08542A] hover:bg-[#EEF4F0] font-medium'
          }`}
        >
          <UserIcon className="w-4 h-4 shrink-0" />
          <span className="truncate">Meu perfil</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTo(AdminView.CONFIGURACOES)}
          className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-xl transition-colors text-sm ${
            activeOrganizerView === null && activeView === AdminView.CONFIGURACOES
              ? 'bg-[#D6E2DC] text-[#08542A] font-bold shadow-2xs'
              : 'text-[#08542A] hover:bg-[#EEF4F0] font-medium'
          }`}
        >
          <SettingsIcon className="w-4 h-4 shrink-0" />
          <span className="truncate">Configurações</span>
        </button>
      </nav>

      <div className="p-3 border-t border-neutral-100">
        <button
          type="button"
          onClick={() => {
            void onLogout();
          }}
          className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm font-semibold text-[#9E0B0F] hover:bg-red-50 transition-colors"
        >
          <LogOutIcon className="w-4 h-4 shrink-0" />
          <span>Sair</span>
        </button>
      </div>
    </div>
  );

  const topSearchPlaceholder =
    activeView === AdminView.EVENTOS || activeView === AdminView.USUARIOS
      ? 'Pesquisar por eventos ou usuários...'
      : activeView === AdminView.AUDITORIA
        ? 'Pesquisar registros de auditoria...'
        : 'Pesquisar por eventos...';

  return (
    <div
      className="min-h-screen w-full bg-[#FAFBF9] text-neutral-900 flex"
      onClick={() => {
        if (openActionMenuUserId) setOpenActionMenuUserId(null);
      }}
    >
      {/* Sidebar Desktop */}
      <aside className="hidden lg:block w-[224px] shrink-0 sticky top-0 h-screen z-20">
        {renderSidebarContent(false)}
      </aside>

      {/* Drawer Mobile */}
      {mobileMenuOpen && (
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

      {/* Área principal */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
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
                  if (activeOrganizerView !== null) {
                    if (
                      val.trim().length > 0 &&
                      activeOrganizerView !== OrganizerView.EXPLORAR
                    ) {
                      setActiveOrganizerView(OrganizerView.EXPLORAR);
                    }
                  } else if (activeView === AdminView.AUDITORIA) {
                    setAuditSearch(val);
                    setAuditPage(1);
                  } else if (
                    val.trim().length > 0 &&
                    activeView !== AdminView.EVENTOS &&
                    activeView !== AdminView.USUARIOS
                  ) {
                    setEventSearch(val);
                    setEventsPage(1);
                    setActiveView(AdminView.EVENTOS);
                  } else if (activeView === AdminView.EVENTOS) {
                    setEventSearch(val);
                    setEventsPage(1);
                  } else if (activeView === AdminView.USUARIOS) {
                    setUserSearch(val);
                    setUsersPage(1);
                  }
                }}
                placeholder={topSearchPlaceholder}
                aria-label={topSearchPlaceholder}
                className="w-full h-10 pl-10 pr-9 rounded-full bg-white text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#29B864] transition-all"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalSearch('');
                    if (activeView === AdminView.EVENTOS) setEventSearch('');
                    if (activeView === AdminView.USUARIOS) setUserSearch('');
                    if (activeView === AdminView.AUDITORIA) setAuditSearch('');
                  }}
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
            onClick={() => navigateToOrganizer(OrganizerView.MEU_PERFIL)}
            aria-label={`Meu perfil — ${user.nome}`}
            title={`${user.nome} · Administrador`}
            className="rounded-full ring-2 ring-white/80 hover:ring-[#29B864] transition-all shrink-0"
          >
            <OrganizerAvatar name={user.nome} photoUrl={user.fotoUrl} size="md" />
          </button>
        </header>

        {activeOrganizerView !== null ? (
          <OrganizerPortal
            key={`admin-org-${user.id}-${organizerPortalSyncKey}`}
            user={user}
            embeddedInAdmin
            externalActiveView={activeOrganizerView}
            externalSelectedEventId={organizerSelectedEventId}
            externalEditingEventId={organizerEditingEventId}
            externalGlobalSearch={globalSearch}
            onExternalViewChange={(nextView) => setActiveOrganizerView(nextView)}
            onEventsSynced={handleEventsSynced}
            onUpdateUser={onUpdateAuthenticatedUser}
            onLogout={onLogout}
          />
        ) : (
          <main className="flex-1 px-4 sm:px-6 lg:px-9 py-6 sm:py-8 max-w-[1180px] w-full mx-auto">
            {viewError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs sm:text-sm text-[#9E0B0F] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2">
                  <AlertCircleIcon className="w-4 h-4 shrink-0" />
                  <span>{viewError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRefreshTick((t) => t + 1)}
                  className="px-3 py-1 rounded-lg bg-white border border-red-200 font-semibold hover:bg-red-100 shrink-0"
                >
                  Tentar novamente
                </button>
              </div>
            )}

            {/* 1. TELA INICIAL DO ADMINISTRADOR */}
            {activeView === AdminView.INICIO && (
              <div className="space-y-8">
                <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h1 className="text-2xl sm:text-[28px] font-bold text-[#08542A] tracking-tight">
                      {getGreetingByHour()}, {user.nome}!
                    </h1>
                    <p className="mt-1 text-sm text-neutral-700">
                      Aqui está um resumo consolidado da plataforma SiSA.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRefreshTick((t) => t + 1)}
                    disabled={loadingDashboard}
                    className="h-9 px-3.5 rounded-xl border border-[#0E6935]/50 bg-white hover:bg-[#ECFDF3] text-xs font-semibold text-[#08542A] inline-flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <RefreshIcon
                      className={`w-3.5 h-3.5 ${loadingDashboard ? 'animate-spin' : ''}`}
                    />
                    <span>Atualizar painel</span>
                  </button>
                </header>

                {/* KPI Cards principais */}
                <section
                  aria-label="Resumo numérico da plataforma"
                  className="grid grid-cols-2 lg:grid-cols-4 gap-4"
                >
                  <button
                    type="button"
                    onClick={() => navigateTo(AdminView.EVENTOS)}
                    className="text-left rounded-xl bg-white border border-[#0E6935]/55 px-4 py-3.5 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-[#08542A]">
                      <CalendarIcon className="w-4 h-4 shrink-0" />
                      <span>Eventos totais</span>
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-[#08542A] tabular-nums pl-6">
                      {dashboard?.totalEvents ?? (loadingDashboard ? '—' : 0)}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setUserFilter('TODOS');
                      setUsersPage(1);
                      navigateTo(AdminView.USUARIOS);
                    }}
                    className="text-left rounded-xl bg-white border border-[#0E6935]/55 px-4 py-3.5 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-[#08542A]">
                      <UsersIcon className="w-4 h-4 shrink-0" />
                      <span>Usuários totais</span>
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-[#08542A] tabular-nums pl-6">
                      {dashboard?.totalUsers ?? (loadingDashboard ? '—' : 0)}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEventStatusFilter(EventStatus.EM_ANDAMENTO);
                      navigateTo(AdminView.EVENTOS);
                    }}
                    className="text-left rounded-xl bg-white border border-[#0E6935]/55 px-4 py-3.5 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-[#08542A]">
                      <ClockIcon className="w-4 h-4 shrink-0" />
                      <span>Em andamento</span>
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-[#08542A] tabular-nums pl-6">
                      {dashboard?.ongoingEvents ?? (loadingDashboard ? '—' : 0)}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setUserFilter('ORGANIZADOR');
                      setUsersPage(1);
                      navigateTo(AdminView.USUARIOS);
                    }}
                    className="text-left rounded-xl bg-white border border-[#0E6935]/55 px-4 py-3.5 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-[#08542A]">
                      <ShieldIcon className="w-4 h-4 shrink-0" />
                      <span>Organizadores ativos</span>
                    </div>
                    <p className="mt-1.5 text-2xl font-bold text-[#08542A] tabular-nums pl-6">
                      {dashboard?.activeOrganizers ?? (loadingDashboard ? '—' : 0)}
                    </p>
                  </button>
                </section>

                {/* Indicadores complementares do painel REST */}
                {dashboard && (
                  <section
                    aria-label="Indicadores complementares"
                    className="grid grid-cols-2 sm:grid-cols-4 gap-3"
                  >
                    <div className="rounded-xl bg-white border border-neutral-200 px-4 py-3">
                      <p className="text-[11px] font-medium text-neutral-600">
                        Inscrições registradas
                      </p>
                      <p className="mt-1 text-lg font-bold text-[#08542A] tabular-nums">
                        {dashboard.totalRegistrations}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white border border-neutral-200 px-4 py-3">
                      <p className="text-[11px] font-medium text-neutral-600">
                        Certificados emitidos
                      </p>
                      <p className="mt-1 text-lg font-bold text-[#08542A] tabular-nums">
                        {dashboard.totalCertificates}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white border border-neutral-200 px-4 py-3">
                      <p className="text-[11px] font-medium text-neutral-600">
                        Inscrições abertas (eventos)
                      </p>
                      <p className="mt-1 text-lg font-bold text-[#08542A] tabular-nums">
                        {dashboard.openRegistrationEvents}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white border border-neutral-200 px-4 py-3">
                      <p className="text-[11px] font-medium text-neutral-600">
                        Solicitações pendentes
                      </p>
                      <p className="mt-1 text-lg font-bold text-[#08542A] tabular-nums">
                        {Math.max(
                          dashboard.pendingOrganizerRequests,
                          pendingRequestsTotal
                        )}
                      </p>
                    </div>
                  </section>
                )}

                {/* Solicitações pendentes de Organizador */}
                <section aria-labelledby="heading-solicitacoes" className="space-y-3.5">
                  <div className="flex items-center justify-between gap-4">
                    <h2
                      id="heading-solicitacoes"
                      className="text-xl font-bold text-[#08542A] tracking-tight"
                    >
                      Solicitações pendentes
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setUserFilter('PENDENTES');
                        setUsersPage(1);
                        navigateTo(AdminView.USUARIOS);
                      }}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-[#08542A] hover:underline whitespace-nowrap"
                    >
                      <span>Ver todas</span>
                      <ChevronRightIcon className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="rounded-2xl bg-white border border-[#0E6935]/55 overflow-hidden">
                    {loadingDashboard ? (
                      <div className="p-8 flex items-center justify-center gap-2 text-sm text-[#08542A]">
                        <SpinnerIcon className="w-4 h-4" />
                        <span>Carregando solicitações...</span>
                      </div>
                    ) : pendingRequests.length === 0 ? (
                      <div className="p-8 text-center">
                        <p className="text-sm font-semibold text-[#08542A]">
                          Nenhuma solicitação pendente de organizador no momento.
                        </p>
                        <p className="mt-1 text-xs text-neutral-600">
                          Novos pedidos de servidores que solicitarem acesso como
                          Organizador aparecerão aqui para aprovação administrativa.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#0E6935]/30">
                        {pendingRequests.slice(0, 6).map((req) => (
                          <div
                            key={req.id}
                            className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAFBF9] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => openUserProfile(req.userId, req)}
                              className="flex items-center gap-3.5 min-w-0 text-left group"
                            >
                              <OrganizerAvatar name={req.userName} size="md" />
                              <div className="min-w-0">
                                <p className="text-sm sm:text-[15px] font-semibold text-neutral-900 group-hover:text-[#08542A] group-hover:underline truncate">
                                  {req.userName}
                                </p>
                                <p className="text-xs text-neutral-500 truncate tabular-nums">
                                  {req.siape
                                    ? `SIAPE ${req.siape} · ${req.institutionalEmail || req.userEmail}`
                                    : req.userEmail}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => {
                                  void handleApproveRequest(req);
                                }}
                                className="h-8 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-60 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                              >
                                <UserCheckIcon className="w-3.5 h-3.5" />
                                <span>Aceitar</span>
                              </button>
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => {
                                  setRejectJustification('');
                                  setPendingRejectRequest(req);
                                }}
                                aria-label={`Recusar solicitação de ${req.userName}`}
                                title="Recusar solicitação"
                                className="p-1.5 rounded-lg text-[#9E0B0F] hover:bg-red-50 transition-colors"
                              >
                                <CloseIcon className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}

            {/* 2. PERFIL DO USUÁRIO / SOLICITANTE */}
            {activeView === AdminView.PERFIL_USUARIO && (
              <div className="max-w-5xl space-y-5 pb-8">
                <div className="flex items-center justify-between gap-4">
                  <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
                    Perfil do usuário
                  </h1>
                  <button
                    type="button"
                    onClick={() => navigateTo(previousView)}
                    className="h-9 px-4 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold inline-flex items-center gap-1 shadow-xs transition-colors"
                  >
                    <ChevronLeftIcon className="w-4 h-4" />
                    <span>Voltar</span>
                  </button>
                </div>

                {loadingDetail && !selectedProfileUser ? (
                  <div className="rounded-2xl bg-white border border-neutral-200 p-10 flex items-center justify-center gap-2 text-sm text-[#08542A]">
                    <SpinnerIcon className="w-4 h-4" />
                    <span>Carregando perfil do usuário...</span>
                  </div>
                ) : selectedProfileUser ? (
                  <>
                    <section className="rounded-2xl bg-[#F7F8F7] border border-neutral-200/90 shadow-sm p-5 sm:p-7">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-6">
                        <OrganizerAvatar
                          name={selectedProfileUser.nome}
                          photoUrl={selectedProfileUser.fotoUrl}
                          size="lg"
                          className="w-28 h-28 border-2 border-white shadow-sm"
                        />

                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h2 className="text-2xl font-bold text-[#08542A]">
                              {selectedProfileUser.nome}
                            </h2>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                selectedProfileUser.status === AccountStatus.ATIVO
                                  ? 'bg-[#D9EAD3] text-[#1E5631]'
                                  : 'bg-[#F4CCCC] text-[#9E0B0F]'
                              }`}
                            >
                              {selectedProfileUser.status === AccountStatus.ATIVO
                                ? 'Ativo'
                                : 'Inativo'}
                            </span>
                            <span className="text-xs font-semibold text-neutral-600">
                              · {getProfileLabel(selectedProfileUser.perfil)}
                            </span>
                            {selectedProfileRequest && (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#92400E]">
                                Solicitação de organizador pendente
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-xs text-neutral-600">
                            {selectedProfileUser.email}
                          </p>

                          <p className="mt-2.5 text-sm text-[#08542A]/90 leading-relaxed max-w-3xl">
                            {selectedProfileUser.biografia ||
                              selectedProfileUser.cargoDescricao ||
                              'Usuário cadastrado na plataforma SiSA do IFCE Campus Cedro.'}
                          </p>
                        </div>
                      </div>
                    </section>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <section className="rounded-2xl bg-white border border-[#0E6935]/55 p-5">
                        <div className="flex items-center gap-2 text-[#08542A]">
                          <LockIcon className="w-4 h-4" />
                          <h3 className="text-base font-bold">Vínculo institucional</h3>
                        </div>

                        <div className="mt-4 space-y-3">
                          <div className="rounded-xl bg-[#F3F4F3] p-3.5 flex items-center gap-3.5">
                            <div className="w-9 h-9 rounded-full bg-white border border-neutral-200 flex items-center justify-center shrink-0">
                              <IdCardIcon className="w-4 h-4 text-[#08542A]" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#08542A]">SIAPE</p>
                              <p className="text-sm text-[#08542A]/90 tabular-nums">
                                {selectedProfileUser.siape ||
                                  selectedProfileRequest?.siape ||
                                  'Não informado'}
                              </p>
                            </div>
                          </div>

                          <div className="rounded-xl bg-[#F3F4F3] p-3.5 flex items-center gap-3.5">
                            <div className="w-9 h-9 rounded-full bg-white border border-neutral-200 flex items-center justify-center shrink-0">
                              <MailIcon className="w-4 h-4 text-[#08542A]" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#08542A]">
                                E-mail institucional
                              </p>
                              <p className="text-sm text-[#08542A]/90 truncate">
                                {selectedProfileUser.institucionalEmail ||
                                  selectedProfileRequest?.institutionalEmail ||
                                  selectedProfileUser.email}
                              </p>
                            </div>
                          </div>
                        </div>
                      </section>

                      <section className="rounded-2xl bg-white border border-[#0E6935]/55 p-5 flex flex-col">
                        <div className="flex items-center gap-2 text-[#08542A]">
                          <UserIcon className="w-4 h-4" />
                          <h3 className="text-base font-bold">
                            Sobre {selectedProfileUser.nome.split(' ')[0]}
                          </h3>
                        </div>

                        {(() => {
                          const bioText =
                            selectedProfileUser.biografia ||
                            selectedProfileRequest?.biography ||
                            selectedProfileUser.cargoDescricao ||
                            'Sem mini biografia informada.';
                          return (
                            <>
                              <div className="mt-3 flex items-center justify-between text-xs text-[#08542A]">
                                <span className="font-medium">Mini bio</span>
                                <span className="tabular-nums font-medium">
                                  {bioText.length}/300
                                </span>
                              </div>
                              <div className="mt-2 flex-1 rounded-xl border border-neutral-300 bg-white p-3.5 min-h-[118px]">
                                <p className="text-xs sm:text-sm text-neutral-800 leading-relaxed">
                                  {bioText}
                                </p>
                              </div>
                            </>
                          );
                        })()}
                      </section>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="text-xs text-neutral-600">
                        Contas possuem apenas inativação administrativa (preservação
                        histórica de eventos e certificados).
                      </p>

                      <div className="flex flex-wrap items-center justify-end gap-2.5">
                        {selectedProfileRequest && (
                          <>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => {
                                void handleApproveRequest(selectedProfileRequest);
                              }}
                              className="h-10 px-5 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 shadow-xs"
                            >
                              <UserCheckIcon className="w-4 h-4" />
                              <span>Aceitar organizador</span>
                            </button>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => {
                                setRejectJustification('');
                                setPendingRejectRequest(selectedProfileRequest);
                              }}
                              className="h-10 px-5 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 shadow-xs"
                            >
                              <CloseIcon className="w-4 h-4" />
                              <span>Recusar</span>
                            </button>
                          </>
                        )}

                        {selectedProfileUser.id !== user.id && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setRoleModalUser(selectedProfileUser);
                                setSelectedNextRole(selectedProfileUser.apiRole);
                                setOrganizerSiape(selectedProfileUser.siape ?? '');
                                setOrganizerInstitutionalEmail(
                                  selectedProfileUser.institucionalEmail ?? ''
                                );
                              }}
                              className="h-9 px-4 rounded-xl border border-[#0E6935] bg-white hover:bg-[#ECFDF3] text-[#08542A] text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5"
                            >
                              <ShieldIcon className="w-4 h-4" />
                              <span>Alterar perfil</span>
                            </button>

                            {selectedProfileUser.perfil === AccessProfile.ORGANIZADOR && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingRevokeOrganizerUser(selectedProfileUser)
                                }
                                className="h-9 px-4 rounded-xl border border-amber-600 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs sm:text-sm font-semibold transition-colors"
                              >
                                Revogar organizador
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setPendingToggleUserStatus(selectedProfileUser)
                              }
                              className={`h-9 px-4 rounded-xl text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs ${
                                selectedProfileUser.status === AccountStatus.ATIVO
                                  ? 'bg-[#9E0B0F] hover:bg-[#7F080B]'
                                  : 'bg-[#29B864] hover:bg-[#219A53]'
                              }`}
                            >
                              {selectedProfileUser.status === AccountStatus.ATIVO
                                ? 'Inativar conta'
                                : 'Reativar conta'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </>
                ) : null}
              </div>
            )}

            {/* 3. EVENTOS — ADMINISTRAÇÃO */}
            {activeView === AdminView.EVENTOS && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
                      Eventos
                    </h1>
                    <p className="mt-0.5 text-sm text-neutral-700">
                      Supervisão completa dos eventos cadastrados na plataforma SiSA.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 self-start">
                    <button
                      type="button"
                      disabled={downloadingPdf}
                      onClick={() => {
                        void handleDownloadEventsPdf();
                      }}
                      className="h-10 px-4 rounded-full border border-[#0E6935] bg-white hover:bg-[#ECFDF3] disabled:opacity-60 text-[#08542A] text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <DownloadIcon className="w-4 h-4" />
                      <span>Relatório Geral PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => navigateToOrganizer(OrganizerView.CRIAR_EVENTO)}
                      className="h-10 px-5 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
                    >
                      <PlusCircleIcon className="w-4 h-4" />
                      <span>Criar evento</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <SearchIcon className="w-4 h-4 text-[#08542A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={eventSearch}
                      onChange={(e) => {
                        setEventSearch(e.target.value);
                        setEventsPage(1);
                      }}
                      placeholder="Buscar por evento específico..."
                      className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:border-[#08542A]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-[#08542A] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includeDeletedEvents}
                        onChange={(e) => {
                          setIncludeDeletedEvents(e.target.checked);
                          setEventsPage(1);
                        }}
                        className="rounded border-[#0E6935] text-[#29B864] focus:ring-[#29B864]"
                      />
                      <span>Incluir excluídos (soft delete)</span>
                    </label>

                    <div className="relative inline-flex items-center shrink-0">
                      <FilterIcon className="w-3.5 h-3.5 text-white absolute left-3 pointer-events-none" />
                      <select
                        aria-label="Filtrar eventos por status"
                        value={eventStatusFilter}
                        onChange={(e) => setEventStatusFilter(e.target.value)}
                        className="h-9 pl-8 pr-7 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-xs font-semibold text-white focus:outline-none cursor-pointer transition-colors"
                      >
                        <option value="TODOS" className="bg-white text-neutral-900">
                          Todos os status
                        </option>
                        {Object.values(EventStatus).map((st) => (
                          <option
                            key={st}
                            value={st}
                            className="bg-white text-neutral-900"
                          >
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {loadingEvents ? (
                  <div className="rounded-2xl bg-white border border-neutral-200 p-10 flex items-center justify-center gap-2 text-sm text-[#08542A]">
                    <SpinnerIcon className="w-4 h-4" />
                    <span>Carregando eventos...</span>
                  </div>
                ) : displayedEvents.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#0E6935]/40 bg-white p-10 text-center space-y-2">
                    <p className="text-sm font-semibold text-[#08542A]">
                      Nenhum evento encontrado com os filtros atuais.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEventSearch('');
                        setGlobalSearch('');
                        setEventStatusFilter('TODOS');
                        setEventsPage(1);
                      }}
                      className="text-xs font-semibold text-[#29B864] underline"
                    >
                      Limpar busca e filtros
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {displayedEvents.map((evt) => {
                      const activeCount =
                        evt.vagasOcupadas ??
                        evt.inscricoes.filter(
                          (i) => i.status === EnrollmentStatus.CONFIRMADA
                        ).length;
                      const isFull = evt.vagas > 0 && activeCount >= evt.vagas;

                      return (
                        <article
                          key={evt.id}
                          className={`rounded-2xl bg-white border shadow-sm hover:shadow-md p-3.5 sm:p-4 flex flex-col md:flex-row items-stretch gap-4 transition-all ${
                            evt.isDeleted
                              ? 'border-red-300 bg-red-50/20'
                              : 'border-[#0E6935]/55'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openEventDetails(evt.id)}
                            className="w-full md:w-64 lg:w-72 shrink-0 rounded-xl overflow-hidden text-left"
                            aria-label={`Visualizar ${evt.titulo}`}
                          >
                            <EventCoverArt
                              title={evt.titulo}
                              area={evt.area}
                              bannerUrl={evt.bannerUrl}
                              theme={evt.bannerTheme}
                              status={evt.status}
                              isSoldOut={isFull}
                              className="h-36 md:h-full min-h-[126px]"
                              size="sm"
                            />
                          </button>

                          <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5 py-0.5">
                            <div>
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => openEventDetails(evt.id)}
                                    className="text-left text-base sm:text-lg font-bold text-[#08542A] hover:underline leading-snug"
                                  >
                                    {evt.titulo}
                                  </button>
                                  {evt.isDeleted && (
                                    <span className="px-2 py-0.5 rounded-full bg-red-100 text-[#9E0B0F] text-[11px] font-bold">
                                      Excluído
                                    </span>
                                  )}
                                </div>

                                {!evt.isDeleted && (
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteEvent(evt)}
                                    aria-label={`Excluir evento ${evt.titulo}`}
                                    title="Excluir evento (soft delete)"
                                    className="p-1.5 rounded-lg text-[#9E0B0F] hover:bg-red-50 transition-colors shrink-0"
                                  >
                                    <TrashIcon className="w-4 h-4" />
                                  </button>
                                )}
                              </div>

                              <p className="mt-1 text-xs sm:text-sm text-neutral-600 line-clamp-2 leading-relaxed">
                                {evt.descricao}
                              </p>

                              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                                <div className="flex items-center gap-2">
                                  <OrganizerAvatar name={evt.organizadorNome} size="xs" />
                                  <span className="text-xs font-semibold text-neutral-800">
                                    {evt.organizadorNome}
                                  </span>
                                </div>
                                <span className="text-xs text-neutral-600 tabular-nums">
                                  {formatEventSchedule(evt)} · {activeCount}/{evt.vagas}{' '}
                                  vagas
                                </span>
                              </div>
                            </div>

                            <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                              <span className="text-xs text-[#08542A]/85 tabular-nums">
                                Início em {formatDateBR(evt.dataInicio)} ·{' '}
                                {formatWorkloadFromMinutes(evt.cargaHorariaMinutos)}
                              </span>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={downloadingPdf}
                                  onClick={() => {
                                    void handleDownloadEventDetailPdf(evt);
                                  }}
                                  className="h-8 px-3.5 rounded-full border border-[#0E6935] text-[#08542A] hover:bg-[#ECFDF3] text-xs font-semibold transition-colors inline-flex items-center gap-1"
                                >
                                  <DownloadIcon className="w-3.5 h-3.5" />
                                  <span>PDF</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEventDetails(evt.id)}
                                  className="h-8 px-5 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold transition-colors whitespace-nowrap shadow-xs"
                                >
                                  Ver detalhes
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}

                    {renderServerPagination(
                      eventsTotal,
                      eventsPageSize,
                      eventsPage,
                      setEventsPage
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4. DETALHES DO EVENTO — SUPERVISÃO ADMIN */}
            {activeView === AdminView.DETALHES_EVENTO && (
              <div className="max-w-5xl space-y-5 pb-8">
                {loadingDetail && !selectedEventDetail ? (
                  <div className="rounded-2xl bg-white border border-neutral-200 p-10 flex items-center justify-center gap-2 text-sm text-[#08542A]">
                    <SpinnerIcon className="w-4 h-4" />
                    <span>Carregando detalhes completos do evento...</span>
                  </div>
                ) : selectedEventDetail ? (
                  <>
                    <div className="relative pt-3">
                      <button
                        type="button"
                        onClick={() => navigateTo(previousView)}
                        className="absolute top-0 left-0 z-30 h-9 px-4 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold inline-flex items-center gap-1 shadow-md transition-colors"
                      >
                        <ChevronLeftIcon className="w-4 h-4" />
                        <span>Voltar</span>
                      </button>

                      <EventCoverArt
                        title={selectedEventDetail.titulo}
                        area={selectedEventDetail.area}
                        bannerUrl={selectedEventDetail.bannerUrl}
                        theme={selectedEventDetail.bannerTheme}
                        status={selectedEventDetail.status}
                        className="h-52 sm:h-64 rounded-2xl border border-neutral-200 shadow-sm"
                        size="lg"
                      />
                    </div>

                    <section className="space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h1 className="text-2xl sm:text-3xl font-bold text-[#08542A] tracking-tight">
                            {selectedEventDetail.titulo}
                          </h1>
                          {selectedEventDetail.isDeleted && (
                            <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-[#9E0B0F] text-xs font-bold">
                              Excluído (soft delete)
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {!selectedEventDetail.isDeleted && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToOrganizer(OrganizerView.EDITAR_EVENTO, {
                                    eventId: selectedEventDetail.id,
                                    editEventId: selectedEventDetail.id,
                                  })
                                }
                                className="h-9 px-3.5 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                              >
                                <EditIcon className="w-4 h-4" />
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  navigateToOrganizer(
                                    OrganizerView.GERENCIAR_FREQUENCIA,
                                    { eventId: selectedEventDetail.id }
                                  )
                                }
                                className="h-9 px-3.5 rounded-xl border border-[#0E6935] bg-white hover:bg-[#ECFDF3] text-[#08542A] text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <ClipboardIcon className="w-4 h-4" />
                                <span>Frequência</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  void openReassignOrganizerModal(selectedEventDetail);
                                }}
                                className="h-9 px-3.5 rounded-xl border border-[#0E6935] bg-white hover:bg-[#ECFDF3] text-[#08542A] text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <UsersIcon className="w-4 h-4" />
                                <span>Alterar responsável</span>
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            disabled={downloadingPdf}
                            onClick={() => {
                              void handleDownloadEventDetailPdf(selectedEventDetail);
                            }}
                            className="h-9 px-3.5 rounded-xl border border-[#0E6935] bg-white hover:bg-[#ECFDF3] disabled:opacity-60 text-[#08542A] text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <DownloadIcon className="w-4 h-4" />
                            <span>Relatório PDF</span>
                          </button>

                          {!selectedEventDetail.isDeleted &&
                            selectedEventDetail.status !== EventStatus.CANCELADO &&
                            selectedEventDetail.status !== EventStatus.ENCERRADO && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelEventReason('');
                                  setPendingCancelEvent(selectedEventDetail);
                                }}
                                className="h-9 px-3.5 rounded-xl border border-[#9E0B0F] bg-white hover:bg-red-50 text-[#9E0B0F] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                              >
                                Cancelar evento
                              </button>
                            )}

                          {!selectedEventDetail.isDeleted && (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteEvent(selectedEventDetail)}
                              className="h-9 px-3.5 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                            >
                              <TrashIcon className="w-4 h-4" />
                              <span>Excluir</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-sm font-semibold text-neutral-800">
                        <OrganizerAvatar
                          name={selectedEventDetail.organizadorNome}
                          size="sm"
                        />
                        <span>{selectedEventDetail.organizadorNome}</span>
                        {selectedEventDetail.organizadorEmail && (
                          <span className="text-xs font-normal text-neutral-500">
                            ({selectedEventDetail.organizadorEmail})
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs sm:text-sm text-neutral-700">
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <CalendarIcon className="w-4 h-4 text-[#08542A] shrink-0" />
                          {formatEventSchedule(selectedEventDetail)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPinIcon className="w-4 h-4 text-[#08542A] shrink-0" />
                          {selectedEventDetail.local}
                        </span>
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <ClockIcon className="w-4 h-4 text-[#08542A] shrink-0" />
                          Carga horária:{' '}
                          {formatWorkloadFromMinutes(
                            selectedEventDetail.cargaHorariaMinutos
                          )}
                        </span>
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <UsersIcon className="w-4 h-4 text-[#08542A] shrink-0" />
                          {selectedEventDetail.vagasOcupadas ??
                            selectedEventDetail.inscricoes.filter(
                              (i) => i.status === EnrollmentStatus.CONFIRMADA
                            ).length}
                          /{selectedEventDetail.vagas} vagas
                        </span>
                      </div>

                      <p className="text-sm sm:text-[15px] text-neutral-700 leading-relaxed pt-1">
                        {selectedEventDetail.descricao}
                      </p>
                    </section>

                    <hr className="border-[#0E6935]/45" />

                    {/* Sessões do Evento */}
                    {selectedEventDetail.sessoes &&
                      selectedEventDetail.sessoes.length > 0 && (
                        <section className="space-y-2.5">
                          <h2 className="text-lg font-bold text-[#08542A]">
                            Sessões programadas ({selectedEventDetail.sessoes.length})
                          </h2>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {selectedEventDetail.sessoes.map((sess) => (
                              <div
                                key={sess.id}
                                className="rounded-xl bg-white border border-neutral-200 px-4 py-3 text-xs space-y-1"
                              >
                                <p className="font-bold text-[#08542A]">
                                  {sess.titulo || 'Sessão do evento'}
                                </p>
                                <p className="text-neutral-700 tabular-nums">
                                  {formatEventSchedule(sess)}
                                </p>
                                {sess.local && (
                                  <p className="text-neutral-600">{sess.local}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                    {/* Atividades vinculadas */}
                    <section className="space-y-3">
                      <h2 className="text-xl font-bold text-[#08542A]">
                        Atividades vinculadas ({selectedEventDetail.subeventos.length})
                      </h2>
                      {selectedEventDetail.subeventos.length === 0 ? (
                        <p className="text-sm text-neutral-600 py-4">
                          Este evento não possui atividades secundárias cadastradas.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          {selectedEventDetail.subeventos.map((sub) => (
                            <article
                              key={sub.id}
                              className="rounded-2xl bg-white border border-neutral-200 p-4 space-y-2 shadow-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="text-sm font-bold text-[#08542A] line-clamp-1">
                                  {sub.titulo}
                                </h3>
                                <StatusLabel status={sub.status} />
                              </div>
                              <p className="text-xs text-neutral-600 line-clamp-2">
                                {sub.descricao}
                              </p>
                              <p className="text-xs text-neutral-700 tabular-nums">
                                {formatEventSchedule(sub)} · {sub.local}
                              </p>
                              <p className="text-xs text-neutral-700 tabular-nums flex items-center gap-1.5">
                                <UsersIcon className="w-3.5 h-3.5 text-[#08542A]" />
                                {sub.vagasOcupadas ?? 0}/{sub.vagas} vagas ocupadas
                              </p>  
                            </article>
                          ))}
                        </div>
                      )}
                    </section>
                  </>
                ) : null}
              </div>
            )}

            {/* 5. USUÁRIOS / SOLICITAÇÕES DE ORGANIZADOR — ADMINISTRAÇÃO */}
            {activeView === AdminView.USUARIOS && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
                      Usuários
                    </h1>
                    <p className="mt-0.5 text-sm text-neutral-700">
                      Gestão de contas, perfis de acesso e solicitações de organizador.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => {
                      void handleDownloadParticipantsPdf();
                    }}
                    className="h-10 px-4 rounded-full border border-[#0E6935] bg-white hover:bg-[#ECFDF3] disabled:opacity-60 text-[#08542A] text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap self-start"
                  >
                    <DownloadIcon className="w-4 h-4" />
                    <span>Relatório de Participantes PDF</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <SearchIcon className="w-4 h-4 text-[#08542A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      disabled={userFilter === 'PENDENTES'}
                      value={userSearch}
                      onChange={(e) => {
                        setUserSearch(e.target.value);
                        setUsersPage(1);
                      }}
                      placeholder={
                        userFilter === 'PENDENTES'
                          ? 'Visualizando solicitações pendentes...'
                          : 'Buscar por usuário (nome, e-mail ou SIAPE)...'
                      }
                      className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:border-[#08542A] disabled:bg-neutral-100"
                    />
                  </div>

                  <div className="relative inline-flex items-center shrink-0">
                    <FilterIcon className="w-3.5 h-3.5 text-[#08542A] absolute left-3 pointer-events-none" />
                    <select
                      aria-label="Filtrar usuários"
                      value={userFilter}
                      onChange={(e) => {
                        setUserFilter(e.target.value);
                        setUsersPage(1);
                      }}
                      className="h-9 pl-8 pr-7 rounded-xl border border-[#0E6935]/60 bg-white text-xs font-semibold text-[#08542A] focus:outline-none focus:border-[#08542A]"
                    >
                      <option value="TODOS">Todos os usuários</option>
                      <option value="ORGANIZADOR">Organizadores</option>
                      <option value="PARTICIPANTE">Participantes</option>
                      <option value="ADMINISTRADOR">Administradores</option>
                      <option value="PENDENTES">Solicitações pendentes</option>
                      <option value="ATIVO">Contas ativas</option>
                      <option value="INATIVO">Contas inativas</option>
                    </select>
                  </div>
                </div>

                {userFilter === 'PENDENTES' ? (
                  <div className="rounded-2xl bg-white border border-[#0E6935]/55 overflow-hidden shadow-sm">
                    {loadingUsers ? (
                      <div className="p-10 flex items-center justify-center gap-2 text-sm text-[#08542A]">
                        <SpinnerIcon className="w-4 h-4" />
                        <span>Carregando solicitações pendentes...</span>
                      </div>
                    ) : pendingRequests.length === 0 ? (
                      <div className="p-10 text-center text-sm text-neutral-600">
                        Nenhuma solicitação pendente de organizador encontrada.
                      </div>
                    ) : (
                      <div className="divide-y divide-neutral-200">
                        {pendingRequests.map((req) => (
                          <div
                            key={req.id}
                            className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAFBF9]"
                          >
                            <button
                              type="button"
                              onClick={() => openUserProfile(req.userId, req)}
                              className="flex items-center gap-3 text-left group min-w-0"
                            >
                              <OrganizerAvatar name={req.userName} size="md" />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-neutral-900 group-hover:text-[#08542A] group-hover:underline truncate">
                                  {req.userName}
                                </p>
                                <p className="text-xs text-neutral-600 truncate">
                                  {req.userEmail}
                                  {req.siape ? ` · SIAPE ${req.siape}` : ''}
                                </p>
                                {req.createdAt && (
                                  <p className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
                                    Solicitado em {formatDateTimeBR(req.createdAt)}
                                  </p>
                                )}
                              </div>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => openUserProfile(req.userId, req)}
                                className="h-8 px-3 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800"
                              >
                                Ver perfil
                              </button>
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => {
                                  void handleApproveRequest(req);
                                }}
                                className="h-8 px-3.5 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1"
                              >
                                <UserCheckIcon className="w-3.5 h-3.5" />
                                <span>Aceitar</span>
                              </button>
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => {
                                  setRejectJustification('');
                                  setPendingRejectRequest(req);
                                }}
                                className="h-8 px-3.5 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] disabled:opacity-60 text-white text-xs font-semibold"
                              >
                                Recusar
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="px-5 pb-4">
                      {renderServerPagination(
                        pendingRequestsTotal,
                        usersPageSize,
                        usersPage,
                        setUsersPage
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="rounded-2xl bg-white border border-[#0E6935]/55 overflow-visible shadow-sm">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-[#ECECEC] border-b border-neutral-200 text-xs sm:text-sm font-bold text-neutral-950">
                              <th className="py-3.5 px-5 first:rounded-tl-2xl">
                                Usuário
                              </th>
                              <th className="py-3.5 px-4">Tipo</th>
                              <th className="py-3.5 px-4">SIAPE</th>
                              <th className="py-3.5 px-4 text-center">Status</th>
                              <th className="py-3.5 px-5 text-center last:rounded-tr-2xl">
                                Ações
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-200 text-xs sm:text-sm">
                            {loadingUsers ? (
                              <tr>
                                <td
                                  colSpan={5}
                                  className="py-10 text-center text-sm text-[#08542A]"
                                >
                                  <span className="inline-flex items-center gap-2">
                                    <SpinnerIcon className="w-4 h-4" />
                                    Carregando usuários...
                                  </span>
                                </td>
                              </tr>
                            ) : users.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={5}
                                  className="py-10 text-center text-sm text-neutral-600"
                                >
                                  Nenhum usuário encontrado para os filtros aplicados.
                                </td>
                              </tr>
                            ) : (
                              users.map((u) => {
                                const isMenuOpen = openActionMenuUserId === u.id;
                                const isActive = u.status === AccountStatus.ATIVO;
                                const pendingReq = pendingRequestByUserId.get(u.id);

                                return (
                                  <tr
                                    key={u.id}
                                    className="hover:bg-[#FAFBF9] transition-colors"
                                  >
                                    <td className="py-3 px-5">
                                      <button
                                        type="button"
                                        onClick={() => openUserProfile(u.id, pendingReq)}
                                        className="flex items-center gap-3 text-left group"
                                      >
                                        <OrganizerAvatar
                                          name={u.nome}
                                          photoUrl={u.fotoUrl}
                                          size="md"
                                        />
                                        <div className="min-w-0">
                                          <p className="font-semibold text-neutral-900 group-hover:text-[#08542A] group-hover:underline">
                                            {u.nome}
                                          </p>
                                          <p className="text-xs text-neutral-600 underline decoration-neutral-400">
                                            {u.email}
                                          </p>
                                        </div>
                                      </button>
                                    </td>

                                    <td className="py-3 px-4 text-neutral-800 whitespace-nowrap">
                                      <span>{getProfileLabel(u.perfil)}</span>
                                      {(u.solicitacaoOrganizadorPendente || pendingReq) && (
                                        <span className="block text-[11px] font-semibold text-[#08542A]">
                                          Solicitação pendente
                                        </span>
                                      )}
                                    </td>

                                    <td className="py-3 px-4 text-neutral-800 tabular-nums font-mono text-xs sm:text-sm">
                                      {u.siape || '—'}
                                    </td>

                                    <td className="py-3 px-4 text-center">
                                      <span
                                        className={`inline-flex items-center justify-center min-w-[66px] px-3 py-0.5 rounded-full text-xs font-semibold ${
                                          isActive
                                            ? 'bg-[#D9EAD3] text-[#1E5631]'
                                            : 'bg-[#F4CCCC] text-[#9E0B0F]'
                                        }`}
                                      >
                                        {isActive ? 'Ativo' : 'Inativo'}
                                      </span>
                                    </td>

                                    <td className="py-3 px-5 text-center relative">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setOpenActionMenuUserId(isMenuOpen ? null : u.id);
                                        }}
                                        aria-label={`Ações para ${u.nome}`}
                                        aria-expanded={isMenuOpen}
                                        className="p-1.5 rounded-lg text-neutral-700 hover:bg-neutral-100 transition-colors"
                                      >
                                        <MoreVerticalIcon className="w-4 h-4" />
                                      </button>

                                      {isMenuOpen && (
                                        <div
                                          onClick={(e) => e.stopPropagation()}
                                          className="absolute right-6 top-10 z-30 w-56 rounded-xl border border-neutral-200 bg-white shadow-xl py-1.5 text-left text-xs"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => openUserProfile(u.id, pendingReq)}
                                            className="w-full px-3.5 py-2 hover:bg-[#ECFDF3] text-neutral-800 font-medium flex items-center gap-2"
                                          >
                                            <UserIcon className="w-3.5 h-3.5 text-[#08542A]" />
                                            <span>Visualizar perfil</span>
                                          </button>

                                          {pendingReq && (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setOpenActionMenuUserId(null);
                                                  void handleApproveRequest(pendingReq);
                                                }}
                                                className="w-full px-3.5 py-2 hover:bg-[#ECFDF3] text-[#08542A] font-semibold flex items-center gap-2"
                                              >
                                                <UserCheckIcon className="w-3.5 h-3.5" />
                                                <span>Aceitar como Organizador</span>
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setOpenActionMenuUserId(null);
                                                  setRejectJustification('');
                                                  setPendingRejectRequest(pendingReq);
                                                }}
                                                className="w-full px-3.5 py-2 hover:bg-red-50 text-[#9E0B0F] font-medium flex items-center gap-2"
                                              >
                                                <CloseIcon className="w-3.5 h-3.5" />
                                                <span>Recusar solicitação</span>
                                              </button>
                                            </>
                                          )}

                                          {u.id !== user.id && (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setOpenActionMenuUserId(null);
                                                  setRoleModalUser(u);
                                                  setSelectedNextRole(u.apiRole);
                                                  setOrganizerSiape(u.siape ?? '');
                                                  setOrganizerInstitutionalEmail(
                                                    u.institucionalEmail ?? ''
                                                  );
                                                }}
                                                className="w-full px-3.5 py-2 hover:bg-[#ECFDF3] text-neutral-800 font-medium flex items-center gap-2"
                                              >
                                                <ShieldIcon className="w-3.5 h-3.5 text-[#08542A]" />
                                                <span>Alterar perfil</span>
                                              </button>

                                              {u.perfil === AccessProfile.ORGANIZADOR && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setOpenActionMenuUserId(null);
                                                    setPendingRevokeOrganizerUser(u);
                                                  }}
                                                  className="w-full px-3.5 py-2 hover:bg-amber-50 text-amber-900 font-medium flex items-center gap-2"
                                                >
                                                  <AlertCircleIcon className="w-3.5 h-3.5 text-amber-700" />
                                                  <span>Revogar perfil organizador</span>
                                                </button>
                                              )}

                                              <div className="my-1 border-t border-neutral-100" />

                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setOpenActionMenuUserId(null);
                                                  setPendingToggleUserStatus(u);
                                                }}
                                                className={`w-full px-3.5 py-2 font-semibold flex items-center gap-2 ${
                                                  isActive
                                                    ? 'hover:bg-red-50 text-[#9E0B0F]'
                                                    : 'hover:bg-[#ECFDF3] text-[#08542A]'
                                                }`}
                                              >
                                                <LockIcon className="w-3.5 h-3.5" />
                                                <span>
                                                  {isActive
                                                    ? 'Inativar conta'
                                                    : 'Reativar conta'}
                                                </span>
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {renderServerPagination(
                      usersTotal,
                      usersPageSize,
                      usersPage,
                      setUsersPage
                    )}
                  </>
                )}
              </div>
            )}

            {/* 6. REGISTROS DE AUDITORIA */}
            {activeView === AdminView.AUDITORIA && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
                      Registros de Auditoria
                    </h1>
                    <p className="mt-0.5 text-sm text-neutral-700">
                      Trilha de eventos e ações administrativas registradas no servidor.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={loadingAudit}
                    onClick={() => setRefreshTick((t) => t + 1)}
                    className="h-9 px-3.5 rounded-xl border border-[#0E6935]/50 bg-white hover:bg-[#ECFDF3] text-xs font-semibold text-[#08542A] inline-flex items-center gap-1.5 self-start"
                  >
                    <RefreshIcon
                      className={`w-3.5 h-3.5 ${loadingAudit ? 'animate-spin' : ''}`}
                    />
                    <span>Atualizar</span>
                  </button>
                </div>

                <div className="relative max-w-md">
                  <SearchIcon className="w-4 h-4 text-[#08542A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={auditSearch}
                    onChange={(e) => {
                      setAuditSearch(e.target.value);
                      setAuditPage(1);
                    }}
                    placeholder="Buscar por ação, entidade ou usuário..."
                    className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:border-[#08542A]"
                  />
                </div>

                <div className="rounded-2xl bg-white border border-[#0E6935]/55 overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#ECECEC] border-b border-neutral-200 text-xs sm:text-sm font-bold text-neutral-950">
                          <th className="py-3.5 px-4">Data/Hora</th>
                          <th className="py-3.5 px-4">Ação</th>
                          <th className="py-3.5 px-4">Responsável</th>
                          <th className="py-3.5 px-4">Descrição</th>
                          <th className="py-3.5 px-4 text-center">Detalhes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 text-xs sm:text-sm">
                        {loadingAudit ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-10 text-center text-sm text-[#08542A]"
                            >
                              <span className="inline-flex items-center gap-2">
                                <SpinnerIcon className="w-4 h-4" />
                                Carregando registros de auditoria...
                              </span>
                            </td>
                          </tr>
                        ) : auditLogs.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-10 text-center text-sm text-neutral-600"
                            >
                              Nenhum registro de auditoria encontrado.
                            </td>
                          </tr>
                        ) : (
                          auditLogs.map((log) => (
                            <tr key={log.id} className="hover:bg-[#FAFBF9]">
                              <td className="py-3 px-4 whitespace-nowrap text-xs text-neutral-600 tabular-nums">
                                {formatDateTimeBR(log.createdAt)}
                              </td>
                              <td className="py-3 px-4 font-semibold text-[#08542A] whitespace-nowrap">
                                {log.action}
                              </td>
                              <td className="py-3 px-4 text-neutral-800">
                                {log.actorName || log.actorEmail || 'Sistema'}
                              </td>
                              <td className="py-3 px-4 text-neutral-700 max-w-md truncate">
                                {log.description}
                              </td>
                              <td className="py-3 px-4 text-center">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void handleOpenAuditDetail(log);
                                  }}
                                  className="px-3 py-1 rounded-lg border border-[#0E6935]/50 text-xs font-semibold text-[#08542A] hover:bg-[#ECFDF3]"
                                >
                                  Ver mais
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {renderServerPagination(
                  auditTotal,
                  auditPageSize,
                  auditPage,
                  setAuditPage
                )}
              </div>
            )}

            {/* 7. CONFIGURAÇÕES DO ADMINISTRADOR */}
            {activeView === AdminView.CONFIGURACOES && (
              <OrganizerSettingsView
                user={user}
                onUserUpdated={onUpdateAuthenticatedUser}
                onNotify={notify}
              />
            )}
          </main>
        )}
      </div>

      {/* Modal: Recusar solicitação de organizador (com justificativa opcional) */}
      {pendingRejectRequest && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !isMutating && setPendingRejectRequest(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-[#08542A]">
                Recusar solicitação de organizador?
              </h2>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setPendingRejectRequest(null)}
                aria-label="Fechar modal"
                className="p-1 rounded-lg text-neutral-500 hover:bg-neutral-100"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-neutral-700">
              <strong>{pendingRejectRequest.userName}</strong> permanecerá cadastrado(a)
              como Participante na plataforma.
            </p>
            <div>
              <label
                htmlFor="reject-justification"
                className="block text-xs font-semibold text-neutral-700 mb-1"
              >
                Justificativa (opcional)
              </label>
              <textarea
                id="reject-justification"
                rows={3}
                value={rejectJustification}
                onChange={(e) => setRejectJustification(e.target.value)}
                placeholder="Informe o motivo da recusa, se desejar..."
                className="w-full rounded-xl border border-neutral-300 p-2.5 text-sm focus:outline-none focus:border-[#08542A]"
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setPendingRejectRequest(null)}
                className="h-9 px-4 rounded-xl border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => {
                  void handleConfirmRejectRequest();
                }}
                className="h-9 px-4 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {isMutating && <SpinnerIcon className="w-3.5 h-3.5" />}
                <span>Confirmar recusa</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Alterar perfil do usuário */}
      {roleModalUser && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !isMutating && setRoleModalUser(null)}
        >
          <form
            onSubmit={(e) => {
              void handleConfirmChangeRole(e);
            }}
            className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-[#08542A]">
                Alterar perfil de acesso
              </h2>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setRoleModalUser(null)}
                aria-label="Fechar modal"
                className="p-1 rounded-lg text-neutral-500 hover:bg-neutral-100"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-neutral-700">
              Selecione o novo perfil para <strong>{roleModalUser.nome}</strong>:
            </p>
            <select
              value={selectedNextRole}
              onChange={(e) => setSelectedNextRole(e.target.value as ApiUserRole)}
              className="w-full h-10 rounded-xl border border-neutral-300 px-3 text-sm focus:outline-none focus:border-[#08542A]"
            >
              <option value="participant">Participante</option>
              <option value="organizer">Organizador</option>
              <option value="admin">Administrador</option>
            </select>

            {selectedNextRole === 'organizer' && (
              <div className="space-y-3 rounded-xl border border-[#0E6935]/25 bg-[#F7FBF8] p-4">
                <p className="text-xs text-neutral-700">
                  Para definir este usuário como Organizador, informe os dados institucionais.
                </p>

                <div className="space-y-1.5">
                  <label
                    htmlFor="role-organizer-siape"
                    className="block text-xs font-semibold text-neutral-700"
                  >
                    SIAPE
                  </label>
                  <div className="relative">
                    <IdCardIcon className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="role-organizer-siape"
                      type="text"
                      value={organizerSiape}
                      onChange={(e) => setOrganizerSiape(e.target.value)}
                      placeholder="Informe o SIAPE"
                      autoComplete="off"
                      required
                      disabled={isMutating}
                      className="w-full h-10 rounded-xl border border-neutral-300 bg-white pl-9 pr-3 text-sm focus:outline-none focus:border-[#08542A] disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="role-organizer-institutional-email"
                    className="block text-xs font-semibold text-neutral-700"
                  >
                    E-mail institucional
                  </label>
                  <div className="relative">
                    <MailIcon className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="role-organizer-institutional-email"
                      type="email"
                      value={organizerInstitutionalEmail}
                      onChange={(e) => setOrganizerInstitutionalEmail(e.target.value)}
                      placeholder="nome@instituicao.edu.br"
                      autoComplete="off"
                      required
                      disabled={isMutating}
                      className="w-full h-10 rounded-xl border border-neutral-300 bg-white pl-9 pr-3 text-sm focus:outline-none focus:border-[#08542A] disabled:opacity-60"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setRoleModalUser(null)}
                className="h-9 px-4 rounded-xl border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {isMutating && <SpinnerIcon className="w-3.5 h-3.5" />}
                <span>Salvar perfil</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Reatribuir responsável do evento */}
      {reassignModalEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !isMutating && setReassignModalEvent(null)}
        >
          <form
            onSubmit={(e) => {
              void handleConfirmReassignOrganizer(e);
            }}
            className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-[#08542A]">
                Alterar responsável pelo evento
              </h2>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setReassignModalEvent(null)}
                aria-label="Fechar modal"
                className="p-1 rounded-lg text-neutral-500 hover:bg-neutral-100"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-neutral-700">
              Evento: <strong>{reassignModalEvent.titulo}</strong>
            </p>
            {loadingCandidates ? (
              <div className="py-4 flex items-center gap-2 text-xs text-[#08542A]">
                <SpinnerIcon className="w-4 h-4" />
                <span>Carregando organizadores ativos...</span>
              </div>
            ) : (
              <select
                required
                value={selectedNewOrganizerId}
                onChange={(e) => setSelectedNewOrganizerId(e.target.value)}
                className="w-full h-10 rounded-xl border border-neutral-300 px-3 text-sm focus:outline-none focus:border-[#08542A]"
              >
                <option value="">Selecione um organizador ativo...</option>
                {organizerCandidates.map((cand) => (
                  <option key={cand.id} value={cand.id}>
                    {cand.nome} ({getProfileLabel(cand.perfil)} · {cand.email})
                  </option>
                ))}
              </select>
            )}
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setReassignModalEvent(null)}
                className="h-9 px-4 rounded-xl border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isMutating || loadingCandidates || !selectedNewOrganizerId}
                className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {isMutating && <SpinnerIcon className="w-3.5 h-3.5" />}
                <span>Confirmar alteração</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Cancelar evento (moderação) */}
      {pendingCancelEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !isMutating && setPendingCancelEvent(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-bold text-[#9E0B0F]">Cancelar evento?</h2>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setPendingCancelEvent(null)}
                aria-label="Fechar modal"
                className="p-1 rounded-lg text-neutral-500 hover:bg-neutral-100"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-neutral-700">
              O evento <strong>{pendingCancelEvent.titulo}</strong> será marcado como
              Cancelado e não permitirá novas inscrições.
            </p>
            <textarea
              rows={2}
              value={cancelEventReason}
              onChange={(e) => setCancelEventReason(e.target.value)}
              placeholder="Motivo do cancelamento (opcional)..."
              className="w-full rounded-xl border border-neutral-300 p-2.5 text-sm focus:outline-none focus:border-[#08542A]"
            />
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setPendingCancelEvent(null)}
                className="h-9 px-4 rounded-xl border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={() => {
                  void handleConfirmCancelEvent();
                }}
                className="h-9 px-4 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {isMutating && <SpinnerIcon className="w-3.5 h-3.5" />}
                <span>Cancelar evento</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Detalhes do Registro de Auditoria */}
      {selectedAuditDetail && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedAuditDetail(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#08542A]">
                  Detalhes da Auditoria
                </h2>
                <p className="text-xs text-neutral-500 tabular-nums">
                  {formatDateTimeBR(selectedAuditDetail.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAuditDetail(null)}
                aria-label="Fechar detalhes"
                className="p-1 rounded-lg text-neutral-500 hover:bg-neutral-100"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            {loadingAuditDetail ? (
              <div className="py-4 flex items-center gap-2 text-xs text-[#08542A]">
                <SpinnerIcon className="w-4 h-4" />
                <span>Carregando metadados...</span>
              </div>
            ) : (
              <div className="space-y-3 text-xs sm:text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#FAFBF9] border border-neutral-200 p-3.5">
                  <div>
                    <p className="text-[11px] font-bold text-neutral-500 uppercase">
                      Ação
                    </p>
                    <p className="font-semibold text-[#08542A]">
                      {selectedAuditDetail.action}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-neutral-500 uppercase">
                      Responsável
                    </p>
                    <p className="text-neutral-800">
                      {selectedAuditDetail.actorName ||
                        selectedAuditDetail.actorEmail ||
                        'Sistema'}
                    </p>
                  </div>
                  {selectedAuditDetail.entityType && (
                    <div>
                      <p className="text-[11px] font-bold text-neutral-500 uppercase">
                        Entidade
                      </p>
                      <p className="text-neutral-800">
                        {selectedAuditDetail.entityType}
                        {selectedAuditDetail.entityId
                          ? ` (${selectedAuditDetail.entityId})`
                          : ''}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <p className="text-xs font-bold text-neutral-700 mb-1">Descrição</p>
                  <p className="text-neutral-800 bg-neutral-50 border border-neutral-200 rounded-xl p-3">
                    {selectedAuditDetail.description}
                  </p>
                </div>

                {selectedAuditDetail.metadata &&
                  Object.keys(selectedAuditDetail.metadata).length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-neutral-700 mb-1">
                        Metadados
                      </p>
                      <pre className="text-[11px] bg-neutral-900 text-neutral-100 rounded-xl p-3 overflow-x-auto">
                        {JSON.stringify(selectedAuditDetail.metadata, null, 2)}
                      </pre>
                    </div>
                  )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modais padrão de confirmação */}
      <ConfirmModal
        open={Boolean(pendingToggleUserStatus)}
        title={
          pendingToggleUserStatus?.status === AccountStatus.ATIVO
            ? 'Inativar conta do usuário?'
            : 'Reativar conta do usuário?'
        }
        description={
          pendingToggleUserStatus
            ? pendingToggleUserStatus.status === AccountStatus.ATIVO
              ? `A conta de ${pendingToggleUserStatus.nome} ficará impedida de acessar a plataforma, mantendo o histórico de eventos e certificados preservado.`
              : `A conta de ${pendingToggleUserStatus.nome} voltará a ter acesso normal à plataforma.`
            : undefined
        }
        onCancel={() => !isMutating && setPendingToggleUserStatus(null)}
        onConfirm={() => {
          void handleConfirmToggleUserStatus();
        }}
      />

      <ConfirmModal
        open={Boolean(pendingRevokeOrganizerUser)}
        title="Revogar perfil de organizador?"
        description={
          pendingRevokeOrganizerUser
            ? `${pendingRevokeOrganizerUser.nome} perderá permissões de organizador e passará a atuar apenas como Participante.`
            : undefined
        }
        onCancel={() => !isMutating && setPendingRevokeOrganizerUser(null)}
        onConfirm={() => {
          void handleConfirmRevokeOrganizer();
        }}
      />

      <ConfirmModal
        open={Boolean(pendingDeleteEvent)}
        title="Excluir evento (soft delete)?"
        description={
          pendingDeleteEvent
            ? `O evento "${pendingDeleteEvent.titulo}" será marcado como excluído e ocultado para participantes, preservando dados históricos.`
            : undefined
        }
        onCancel={() => !isMutating && setPendingDeleteEvent(null)}
        onConfirm={() => {
          void handleConfirmDeleteEvent();
        }}
      />

      {/* Modal público de validação de certificado */}
      {validationModalOpen && (
        <CertificateValidationModal
          onClose={() => setValidationModalOpen(false)}
        />
      )}

      {/* Toast flutuante */}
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
