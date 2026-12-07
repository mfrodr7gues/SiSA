import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  CloseIcon,
  DownloadIcon,
  InfoIcon,
  LockIcon,
  SearchIcon,
  SpinnerIcon,
  UserCheckIcon,
} from '../NativeIcons';
import {
  AttendanceRecord,
  EnrollmentStatus,
  EventStatus,
  ScientificEvent,
} from '../../types/events';
import {
  ApiError,
  attendanceApi,
  registrationsApi,
  triggerBlobDownload,
} from '../../api';
import { OrganizerAvatar, StatusLabel } from './EventCoverArt';
import { ConfirmModal } from './ConfirmModal';

interface AttendanceRowItem {
  registrationId: string;
  participantName: string;
  participantEmail: string;
  recordedAttendance?: AttendanceRecord;
}

interface AttendanceManagerViewProps {
  event: ScientificEvent;
  onBack: () => void;
  onAttendanceUpdated?: () => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AttendanceManagerView: React.FC<AttendanceManagerViewProps> = ({
  event,
  onBack,
  onAttendanceUpdated,
  onNotify,
}) => {
  const [selectedScope, setSelectedScope] = useState<'event' | string>('event');
  const [rows, setRows] = useState<AttendanceRowItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);

  // Apenas para registros pendentes (ainda não gravados na API)
  const [pendingSelection, setPendingSelection] = useState<
    Record<string, boolean | undefined>
  >({});
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [confirmLaunchOpen, setConfirmLaunchOpen] = useState<boolean>(false);

  const selectedActivity = useMemo(
    () =>
      selectedScope === 'event'
        ? null
        : event.subeventos.find((s) => s.id === selectedScope) ?? null,
    [selectedScope, event.subeventos]
  );

  const activeStatus = selectedActivity ? selectedActivity.status : event.status;
  const isLockedByRN014 =
    activeStatus === EventStatus.ENCERRADO || activeStatus === EventStatus.CANCELADO;

  const loadScopeData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setPendingSelection({});

    try {
      if (selectedScope === 'event') {
        const [regRes, attRes] = await Promise.all([
          registrationsApi.listRegistrations({ event: event.id }),
          attendanceApi.listEventAttendances({ event: event.id }),
        ]);

        const attByReg = new Map<string, AttendanceRecord>();
        for (const record of attRes.results) {
          if (record.registrationId) {
            attByReg.set(record.registrationId, record);
          }
        }

        const activeRegs = regRes.results.filter(
          (r) => r.status === EnrollmentStatus.CONFIRMADA
        );
        setRows(
          activeRegs.map((r) => ({
            registrationId: r.id,
            participantName: r.participanteNome,
            participantEmail: r.participanteEmail,
            recordedAttendance:
              attByReg.get(r.id) ??
              (r.presencaRegistrada
                ? {
                    id: r.attendanceId || r.id,
                    registrationId: r.id,
                    present: r.presenca,
                    confirmed: true,
                  }
                : undefined),
          }))
        );
      } else {
        const [regRes, attRes] = await Promise.all([
          registrationsApi.listActivityRegistrations({ activity: selectedScope }),
          attendanceApi.listActivityAttendances({ activity: selectedScope }),
        ]);

        const attByReg = new Map<string, AttendanceRecord>();
        for (const record of attRes.results) {
          if (record.registrationId) {
            attByReg.set(record.registrationId, record);
          }
        }

        const activeRegs = regRes.results.filter(
          (r) => r.status === EnrollmentStatus.CONFIRMADA
        );
        setRows(
          activeRegs.map((r) => ({
            registrationId: r.id,
            participantName: r.participantName,
            participantEmail: r.participantEmail,
            recordedAttendance:
              attByReg.get(r.id) ??
              (r.attendanceRecorded && r.presenca !== null && r.presenca !== undefined
                ? {
                    id: r.id,
                    registrationId: r.id,
                    present: r.presenca,
                    confirmed: true,
                  }
                : undefined),
          }))
        );
      }
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível carregar as inscrições e frequências deste evento.'
      );
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [event.id, selectedScope]);

  useEffect(() => {
    void loadScopeData();
  }, [loadScopeData]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (item) =>
        item.participantName.toLowerCase().includes(q) ||
        item.participantEmail.toLowerCase().includes(q)
    );
  }, [rows, searchTerm]);

  const recordedCount = useMemo(
    () => rows.filter((r) => Boolean(r.recordedAttendance)).length,
    [rows]
  );
  const recordedPresentCount = useMemo(
    () => rows.filter((r) => r.recordedAttendance?.present).length,
    [rows]
  );

  const pendingToSubmit = useMemo(
    () =>
      rows.filter(
        (r) =>
          !r.recordedAttendance &&
          typeof pendingSelection[r.registrationId] === 'boolean'
      ),
    [rows, pendingSelection]
  );

  const setPresenceValue = (registrationId: string, value: boolean) => {
    if (isLockedByRN014) return;
    setPendingSelection((prev) => ({
      ...prev,
      [registrationId]: value,
    }));
  };

  const handleConfirmLaunch = async () => {
    setConfirmLaunchOpen(false);
    if (pendingToSubmit.length === 0) {
      onNotify(
        'Selecione Presente ou Ausente para pelo menos um participante pendente.',
        'info'
      );
      return;
    }

    setSubmitting(true);
    let successCount = 0;
    let firstError: string | null = null;

    for (const row of pendingToSubmit) {
      const present = Boolean(pendingSelection[row.registrationId]);
      try {
        if (selectedScope === 'event') {
          await attendanceApi.registerEventAttendance({
            registration: row.registrationId,
            present,
            confirmar: true,
          });
        } else {
          await attendanceApi.registerActivityAttendance({
            registration: row.registrationId,
            present,
            confirmar: true,
          });
        }
        successCount += 1;
      } catch (err) {
        if (!firstError) {
          firstError =
            err instanceof ApiError
              ? err.message
              : 'Erro ao registrar uma das frequências.';
        }
      }
    }

    setSubmitting(false);
    await loadScopeData();
    onAttendanceUpdated?.();

    if (successCount > 0 && !firstError) {
      onNotify(
        `${successCount} registro(s) de frequência confirmados com sucesso.`,
        'success'
      );
    } else if (successCount > 0 && firstError) {
      onNotify(
        `${successCount} registro(s) salvos, mas houve falha em outro(s): ${firstError}`,
        'info'
      );
    } else if (firstError) {
      onNotify(firstError, 'error');
    }
  };

  const handleDownloadOfficialPdf = async () => {
    setDownloadingPdf(true);
    try {
      const { blob, filename } =
        selectedScope === 'event'
          ? await attendanceApi.downloadEventAttendancePdf(event.id)
          : await attendanceApi.downloadActivityAttendancePdf(selectedScope);
      triggerBlobDownload(blob, filename);
      onNotify('Lista oficial de frequência (PDF) baixada com sucesso.', 'success');
    } catch (err) {
      onNotify(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível gerar o PDF oficial de frequência.',
        'error'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="h-9 px-4 rounded-full bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors"
        >
          <ChevronLeftIcon className="w-4 h-4" />
          <span>Voltar</span>
        </button>

        <button
          type="button"
          disabled={downloadingPdf || rows.length === 0}
          onClick={handleDownloadOfficialPdf}
          className="h-9 px-4 rounded-lg border border-[#0E6935]/50 bg-white text-xs font-semibold text-[#08542A] hover:bg-[#ECFDF3] disabled:opacity-45 transition-colors inline-flex items-center gap-1.5"
        >
          {downloadingPdf ? (
            <SpinnerIcon className="w-3.5 h-3.5" />
          ) : (
            <DownloadIcon className="w-3.5 h-3.5" />
          )}
          <span>Lista oficial (PDF)</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
              Gerenciar frequência
            </h1>
            <StatusLabel status={activeStatus} />
          </div>
          <p className="mt-0.5 text-sm text-neutral-700">
            <strong className="text-[#08542A]">
              {selectedActivity ? selectedActivity.titulo : event.titulo}
            </strong>{' '}
            ·{' '}
            <span className="tabular-nums">
              {recordedPresentCount} presente(s) confirmado(s) de {rows.length}{' '}
              inscrito(s) ({recordedCount} já lançada(s))
            </span>
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <SearchIcon className="w-4 h-4 text-[#08542A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar participante..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#0E6935]/55 bg-white text-xs sm:text-sm text-neutral-900 placeholder:text-neutral-500 focus:outline-none focus:border-[#08542A]"
          />
        </div>
      </div>

      {/* Seletor de escopo: Evento principal vs Atividade */}
      {event.subeventos.length > 0 && (
        <div className="rounded-xl bg-white border border-[#0E6935]/35 p-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[#08542A] mr-1">Escopo:</span>
          <button
            type="button"
            onClick={() => setSelectedScope('event')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors ${
              selectedScope === 'event'
                ? 'bg-[#044C23] text-white'
                : 'bg-[#F3F5F4] text-[#08542A] hover:bg-[#DCFCE7]'
            }`}
          >
            Evento principal
          </button>
          {event.subeventos.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSelectedScope(sub.id)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors max-w-[220px] truncate ${
                selectedScope === sub.id
                  ? 'bg-[#044C23] text-white'
                  : 'bg-[#F3F5F4] text-[#08542A] hover:bg-[#DCFCE7]'
              }`}
            >
              {sub.titulo}
            </button>
          ))}
        </div>
      )}

      {isLockedByRN014 && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex items-start gap-2.5 text-xs text-amber-900"
        >
          <LockIcon className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Registro de frequência bloqueado (RN014)</p>
            <p className="mt-0.5 leading-relaxed">
              O registro de presença não pode ser alterado após o encerramento ou
              cancelamento. Você ainda pode baixar o PDF oficial da lista.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#0E6935]/25 bg-[#F4F8F5] px-4 py-3 text-xs text-[#08542A] flex items-start gap-2.5">
        <InfoIcon className="w-4 h-4 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Cada inscrição aceita <strong>1 registro definitivo de presença</strong> (sem
          edição posterior). A emissão dos certificados é processada automaticamente pelo
          servidor após o encerramento e confirmação das presenças.
        </p>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800 flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2">
            <AlertCircleIcon className="w-4 h-4 shrink-0" />
            {loadError}
          </span>
          <button
            type="button"
            onClick={() => void loadScopeData()}
            className="text-xs font-bold underline shrink-0"
          >
            Tentar novamente
          </button>
        </div>
      )}

      <section className="rounded-2xl bg-white border border-neutral-200/90 shadow-sm overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#0E6935]/40 flex flex-wrap items-center justify-between gap-4">
          <div className="grid grid-cols-[52px_1fr] sm:grid-cols-[56px_minmax(220px,1fr)_auto] items-center gap-4 flex-1 text-sm font-bold text-[#08542A]">
            <span>Foto</span>
            <span>Nome e sobrenome</span>
            <span className="hidden sm:inline">Presente/ausente</span>
          </div>

          <button
            type="button"
            disabled={isLockedByRN014 || submitting || pendingToSubmit.length === 0}
            onClick={() => setConfirmLaunchOpen(true)}
            className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0"
          >
            {submitting ? (
              <SpinnerIcon className="w-4 h-4" />
            ) : (
              <ArrowUpRightIcon className="w-4 h-4" />
            )}
            <span>
              Lançar frequência
              {pendingToSubmit.length > 0 ? ` (${pendingToSubmit.length})` : ''}
            </span>
          </button>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-[#08542A]">
            <SpinnerIcon className="w-4 h-4" />
            <span>Carregando lista de inscritos e frequências...</span>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-neutral-600">
            Ainda não há participantes inscritos com inscrição ativa neste escopo.
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-600">
            Nenhum participante encontrado para &ldquo;{searchTerm}&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-neutral-100">
            {filteredRows.map((item) => {
              const recorded = item.recordedAttendance;
              const selectedVal = pendingSelection[item.registrationId];

              return (
                <div
                  key={item.registrationId}
                  className="px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50/75 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <OrganizerAvatar
                      name={item.participantName}
                      size="md"
                      className="w-10 h-10 text-sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm sm:text-[15px] font-medium text-neutral-900 truncate">
                        {item.participantName}
                      </p>
                      <p className="text-xs text-neutral-500 truncate">
                        {item.participantEmail}
                      </p>
                    </div>
                  </div>

                  {recorded ? (
                    <div className="flex items-center gap-2 shrink-0 pl-14 sm:pl-0">
                      <span
                        className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                          recorded.present
                            ? 'bg-[#DCFCE7] text-[#08542A] border border-[#29B864]/40'
                            : 'bg-red-50 text-[#9E0B0F] border border-red-200'
                        }`}
                      >
                        <CheckCircleIcon className="w-3.5 h-3.5" />
                        <span>
                          {recorded.present
                            ? 'Presente (registrado)'
                            : 'Ausente (registrado)'}
                        </span>
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5 shrink-0 pl-14 sm:pl-0">
                      <button
                        type="button"
                        disabled={isLockedByRN014 || submitting}
                        onClick={() => setPresenceValue(item.registrationId, true)}
                        aria-pressed={selectedVal === true}
                        className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          selectedVal === true
                            ? 'bg-[#22A859] text-white ring-2 ring-[#08542A] shadow-xs'
                            : 'bg-[#29B864]/20 text-[#08542A] hover:bg-[#29B864]/35'
                        } ${isLockedByRN014 ? 'opacity-65 cursor-not-allowed' : ''}`}
                      >
                        <UserCheckIcon className="w-3.5 h-3.5" />
                        <span>Presente</span>
                      </button>

                      <button
                        type="button"
                        disabled={isLockedByRN014 || submitting}
                        onClick={() => setPresenceValue(item.registrationId, false)}
                        aria-pressed={selectedVal === false}
                        className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                          selectedVal === false
                            ? 'bg-[#9E0B0F] text-white ring-2 ring-[#5E0507] shadow-xs'
                            : 'bg-[#9E0B0F]/15 text-[#9E0B0F] hover:bg-[#9E0B0F]/25'
                        } ${isLockedByRN014 ? 'opacity-65 cursor-not-allowed' : ''}`}
                      >
                        <CloseIcon className="w-3.5 h-3.5" />
                        <span>Ausente</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmModal
        open={confirmLaunchOpen}
        title="Confirmar lançamento de frequência?"
        description={`Serão gravados ${pendingToSubmit.length} registro(s) definitivo(s) na API do SiSA. Esta operação não pode ser desfeita depois de confirmada.`}
        onCancel={() => setConfirmLaunchOpen(false)}
        onConfirm={() => {
          void handleConfirmLaunch();
        }}
      />
    </div>
  );
};
