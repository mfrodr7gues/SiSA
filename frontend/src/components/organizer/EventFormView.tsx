
import React, { useRef, useState } from 'react';
import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  CalendarIcon,
  EditIcon,
  ImageIcon,
  MapPinIcon,
  PlusCircleIcon,
  SpinnerIcon,
  TrashIcon,
} from '../NativeIcons';
import {
  BannerTheme,
  EventStatus,
  ScientificEvent,
  SubEvent,
} from '../../types/events';
import { UserAccount } from '../../types/auth';
import {
  formatEventSchedule,
  splitIsoDateAndTime,
  toIsoDateTime,
} from '../../api/mappers';
import { ConfirmModal } from './ConfirmModal';
import { StatusLabel } from './EventCoverArt';

export interface EventFormSubmission {
  titulo: string;
  descricao: string;
  tipo: string;
  area: string;
  dataInicio: string;
  horaInicio: string;
  dataFim: string;
  horaFim: string;
  inscricaoInicio: string;
  inscricaoFim: string;
  local: string;
  vagas: number;
  bannerUrl?: string;
  bannerFile?: File | null;
  bannerTheme: BannerTheme;
  subeventos: SubEvent[];
}

interface EventFormViewProps {
  mode: 'create' | 'edit';
  initialEvent?: ScientificEvent | null;
  currentUser: UserAccount;
  isSubmitting?: boolean;
  submitError?: string | null;
  onSubmit: (payload: EventFormSubmission) => Promise<void> | void;
  onCancel: () => void;
}

const BANNER_THEMES: BannerTheme[] = ['emerald', 'forest', 'teal', 'sage'];

function readImageFile(
  file: File,
  onSuccess: (dataUrl: string, rawFile: File) => void,
  onError: (msg: string) => void
): void {
  if (!file.type.startsWith('image/')) {
    onError('Envie apenas arquivos de imagem no formato JPG ou PNG.');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    onError('A imagem excede o limite de 10 MB.');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      onSuccess(reader.result, file);
    }
  };
  reader.readAsDataURL(file);
}

function getDefaultDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export const EventFormView: React.FC<EventFormViewProps> = ({
  mode,
  initialEvent,
  currentUser,
  isSubmitting = false,
  submitError = null,
  onSubmit,
  onCancel,
}) => {
  const mainBannerInputRef = useRef<HTMLInputElement | null>(null);
  const activityBoxRef = useRef<HTMLElement | null>(null);

  const defaultStartDate = initialEvent?.dataInicio || getDefaultDateOffset(7);
  const defaultEndDate = initialEvent?.dataFim || defaultStartDate;
  const parsedRegStart = splitIsoDateAndTime(
    initialEvent?.inscricaoInicio,
    getDefaultDateOffset(0),
    '08:00'
  );
  const parsedRegEnd = splitIsoDateAndTime(
    initialEvent?.inscricaoFim,
    defaultStartDate,
    initialEvent?.horaInicio || '08:00'
  );

  const [titulo, setTitulo] = useState<string>(initialEvent?.titulo || '');
  const [tipo, setTipo] = useState<string>(initialEvent?.tipo || 'Seminário');
  const [dataInicio, setDataInicio] = useState<string>(defaultStartDate);
  const [horaInicio, setHoraInicio] = useState<string>(
    initialEvent?.horaInicio || '08:00'
  );
  const [dataFim, setDataFim] = useState<string>(defaultEndDate);
  const [horaFim, setHoraFim] = useState<string>(initialEvent?.horaFim || '17:00');
  const [regStartDate, setRegStartDate] = useState<string>(parsedRegStart.date);
  const [regStartTime, setRegStartTime] = useState<string>(parsedRegStart.time);
  const [regEndDate, setRegEndDate] = useState<string>(parsedRegEnd.date);
  const [regEndTime, setRegEndTime] = useState<string>(parsedRegEnd.time);
  const [local, setLocal] = useState<string>(initialEvent?.local || '');
  const [area, setArea] = useState<string>(
    initialEvent?.area || 'Ciência, Tecnologia e Extensão'
  );
  const [vagas, setVagas] = useState<string>(String(initialEvent?.vagas ?? 60));
  const [descricao, setDescricao] = useState<string>(initialEvent?.descricao || '');
  const [bannerUrl, setBannerUrl] = useState<string | undefined>(
    initialEvent?.bannerUrl
  );
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [isDraggingMain, setIsDraggingMain] = useState<boolean>(false);

  const [hasActivities, setHasActivities] = useState<boolean>(
    (initialEvent?.subeventos.length ?? 0) > 0
  );
  const [subeventos, setSubeventos] = useState<SubEvent[]>(
    initialEvent?.subeventos ?? []
  );

  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [subTitulo, setSubTitulo] = useState<string>('');
  const [subTipo, setSubTipo] = useState<string>('Minicurso');
  const [subDataInicio, setSubDataInicio] = useState<string>(defaultStartDate);
  const [subHoraInicio, setSubHoraInicio] = useState<string>('08:00');
  const [subDataFim, setSubDataFim] = useState<string>(defaultEndDate);
  const [subHoraFim, setSubHoraFim] = useState<string>('10:00');
  const [subLocal, setSubLocal] = useState<string>('');
  const [subVagas, setSubVagas] = useState<string>('30');
  const [subDescricao, setSubDescricao] = useState<string>('');

  const [mainError, setMainError] = useState<string | null>(null);
  const [subError, setSubError] = useState<string | null>(null);

  const [confirmPublishOpen, setConfirmPublishOpen] = useState<boolean>(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState<boolean>(false);
  const [pendingPayload, setPendingPayload] = useState<EventFormSubmission | null>(
    null
  );

  const resetSubForm = () => {
    setEditingSubId(null);
    setSubTitulo('');
    setSubTipo('Minicurso');
    setSubDataInicio(dataInicio);
    setSubHoraInicio('08:00');
    setSubDataFim(dataFim);
    setSubHoraFim('10:00');
    setSubLocal('');
    setSubVagas('30');
    setSubDescricao('');
    setSubError(null);
  };

  const handleAddOrUpdateSubEvent = () => {
    if (subTitulo.trim().length < 3) {
      setSubError('Informe o título da atividade (mínimo 3 caracteres).');
      return;
    }
    if (!subDataInicio || !subDataFim) {
      setSubError('Informe as datas de início e término da atividade.');
      return;
    }
    if (
      toIsoDateTime(subDataFim, subHoraFim || '10:00') <=
      toIsoDateTime(subDataInicio, subHoraInicio || '08:00')
    ) {
      setSubError('O término da atividade deve ser posterior ao início.');
      return;
    }
    if (subLocal.trim().length < 2) {
      setSubError('Informe o local onde a atividade será realizada.');
      return;
    }
    const parsedVagas = Number(subVagas);
    if (!Number.isFinite(parsedVagas) || parsedVagas < 1) {
      setSubError('Informe um número válido de vagas para a atividade.');
      return;
    }
    if (subDescricao.trim().length < 5) {
      setSubError('Descreva brevemente o conteúdo da atividade.');
      return;
    }

    setSubError(null);

    if (editingSubId) {
      setSubeventos((prev) =>
        prev.map((item) =>
          item.id === editingSubId
            ? {
                ...item,
                titulo: subTitulo.trim(),
                tipo: subTipo.trim() || 'Atividade',
                descricao: subDescricao.trim(),
                dataInicio: subDataInicio,
                horaInicio: subHoraInicio || '08:00',
                dataFim: subDataFim,
                horaFim: subHoraFim || '10:00',
                local: subLocal.trim(),
                vagas: Math.round(parsedVagas),
                cargaHorariaMinutos: 0,
              }
            : item
        )
      );
    } else {
      const nextTheme =
        BANNER_THEMES[(subeventos.length + 1) % BANNER_THEMES.length];
      const newSub: SubEvent = {
        id: `temp-sub-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        titulo: subTitulo.trim(),
        tipo: subTipo.trim() || 'Atividade',
        descricao: subDescricao.trim(),
        organizadorNome: currentUser.nome,
        dataInicio: subDataInicio,
        horaInicio: subHoraInicio || '08:00',
        dataFim: subDataFim,
        horaFim: subHoraFim || '10:00',
        local: subLocal.trim(),
        vagas: Math.round(parsedVagas),
        cargaHorariaMinutos: 0,
        inscritosIds: [],
        status: EventStatus.EM_BREVE,
        bannerTheme: nextTheme,
      };
      setSubeventos((prev) => [...prev, newSub]);
    }

    resetSubForm();
  };

  const handleEditSubEvent = (sub: SubEvent) => {
    setEditingSubId(sub.id);
    setSubTitulo(sub.titulo);
    setSubTipo(sub.tipo || 'Minicurso');
    setSubDataInicio(sub.dataInicio);
    setSubHoraInicio(sub.horaInicio);
    setSubDataFim(sub.dataFim);
    setSubHoraFim(sub.horaFim);
    setSubLocal(sub.local);
    setSubVagas(String(sub.vagas));
    setSubDescricao(sub.descricao);
    setSubError(null);
  };

  const handleRemoveSubEvent = (subId: string) => {
    setSubeventos((prev) => prev.filter((item) => item.id !== subId));
    if (editingSubId === subId) {
      resetSubForm();
    }
  };

  const handleValidateAndAskPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (titulo.trim().length < 3) {
      setMainError('Informe o título do evento (mínimo 3 caracteres).');
      return;
    }
    if (tipo.trim().length < 2) {
      setMainError('Informe o tipo do evento (ex.: Seminário, Palestra, Workshop).');
      return;
    }
    if (!dataInicio || !dataFim) {
      setMainError('Informe as datas de início e término do evento.');
      return;
    }
    const eventStartIso = toIsoDateTime(dataInicio, horaInicio || '08:00');
    const eventEndIso = toIsoDateTime(dataFim, horaFim || '17:00');
    if (eventEndIso <= eventStartIso) {
      setMainError('A data e hora de término devem ser posteriores ao início.');
      return;
    }
    if (!regStartDate || !regEndDate) {
      setMainError('Informe o período de abertura e encerramento das inscrições.');
      return;
    }
    const regStartIso = toIsoDateTime(regStartDate, regStartTime || '08:00');
    const regEndIso = toIsoDateTime(regEndDate, regEndTime || '23:59');
    if (regEndIso <= regStartIso) {
      setMainError('O encerramento das inscrições deve ser posterior à abertura.');
      return;
    }
    if (local.trim().length < 2) {
      setMainError('Informe o local de realização do evento.');
      return;
    }
    const parsedVagas = Number(vagas);
    if (!Number.isFinite(parsedVagas) || parsedVagas < 1) {
      setMainError('Informe a quantidade máxima de vagas (mínimo 1).');
      return;
    }
    if (descricao.trim().length < 10) {
      setMainError('Informe uma descrição com pelo menos 10 caracteres.');
      return;
    }

    setMainError(null);

    const chosenTheme: BannerTheme =
      initialEvent?.bannerTheme ??
      BANNER_THEMES[titulo.trim().length % BANNER_THEMES.length];

    const payload: EventFormSubmission = {
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      tipo: tipo.trim(),
      area: area.trim() || tipo.trim(),
      dataInicio,
      horaInicio: horaInicio || '08:00',
      dataFim,
      horaFim: horaFim || '17:00',
      inscricaoInicio: regStartIso,
      inscricaoFim: regEndIso,
      local: local.trim(),
      vagas: Math.round(parsedVagas),
      bannerUrl,
      bannerFile,
      bannerTheme: chosenTheme,
      subeventos: hasActivities ? subeventos : [],
    };

    if (mode === 'edit') {
      await onSubmit(payload);
      return;
    }

    setPendingPayload(payload);
    setConfirmPublishOpen(true);
  };

  const combinedError = mainError || submitError;

  return (
    <div className="max-w-2xl mx-auto pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
            {mode === 'create' ? 'Criar evento' : 'Editar evento'}
          </h1>
          <p className="mt-0.5 text-sm text-neutral-700">
            Preencha as informações do evento.
          </p>
        </div>
        {mode === 'edit' && initialEvent && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-neutral-500">Status atual:</span>
            <StatusLabel status={initialEvent.status} />
          </div>
        )}
      </div>

      <form onSubmit={handleValidateAndAskPublish} className="mt-6 space-y-5" noValidate>
        {combinedError && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800 flex items-start gap-2.5"
          >
            <AlertCircleIcon className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span>{combinedError}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="event-title"
            className="block text-sm font-bold text-[#08542A] mb-1.5"
          >
            Título do evento
          </label>
          <input
            id="event-title"
            type="text"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Ex: II Encontro NUGEDS"
            className="w-full h-10 px-3.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#08542A]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="event-type"
              className="block text-sm font-bold text-[#08542A] mb-1.5"
            >
              Tipo do evento
            </label>
            <input
              id="event-type"
              type="text"
              list="sisa-event-types"
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
              placeholder="Ex: Seminário, Workshop, Congresso"
              className="w-full h-10 px-3.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#08542A]"
            />
            <datalist id="sisa-event-types">
              <option value="Seminário" />
              <option value="Congresso" />
              <option value="Workshop" />
              <option value="Palestra" />
              <option value="Minicurso" />
              <option value="Encontro Científico" />
              <option value="Semana Acadêmica" />
              <option value="Mesa Redonda" />
            </datalist>
          </div>

          <div>
            <label
              htmlFor="event-area"
              className="block text-sm font-bold text-[#08542A] mb-1.5"
            >
              Área temática
            </label>
            <input
              id="event-area"
              type="text"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Ex: Informática e Educação"
              className="w-full h-10 px-3.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="event-start-date"
              className="block text-sm font-bold text-[#08542A] mb-1.5"
            >
              Data e hora de início
            </label>
            <div className="grid grid-cols-[1fr_92px] gap-2">
              <div className="relative">
                <CalendarIcon className="w-4 h-4 text-[#08542A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="event-start-date"
                  type="date"
                  value={dataInicio}
                  onChange={(e) => setDataInicio(e.target.value)}
                  className="w-full h-10 pl-9 pr-2.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 tabular-nums focus:outline-none focus:border-[#08542A]"
                />
              </div>
              <input
                type="time"
                aria-label="Horário de início"
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
                className="h-10 px-2 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 tabular-nums focus:outline-none focus:border-[#08542A]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="event-end-date"
              className="block text-sm font-bold text-[#08542A] mb-1.5"
            >
              Data e hora de término
            </label>
            <div className="grid grid-cols-[1fr_92px] gap-2">
              <div className="relative">
                <CalendarIcon className="w-4 h-4 text-[#08542A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="event-end-date"
                  type="date"
                  value={dataFim}
                  onChange={(e) => setDataFim(e.target.value)}
                  className="w-full h-10 pl-9 pr-2.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 tabular-nums focus:outline-none focus:border-[#08542A]"
                />
              </div>
              <input
                type="time"
                aria-label="Horário de término"
                value={horaFim}
                onChange={(e) => setHoraFim(e.target.value)}
                className="h-10 px-2 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 tabular-nums focus:outline-none focus:border-[#08542A]"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="event-reg-start-date"
              className="block text-sm font-bold text-[#08542A] mb-1.5"
            >
              Abertura das inscrições
            </label>
            <div className="grid grid-cols-[1fr_92px] gap-2">
              <div className="relative">
                <CalendarIcon className="w-4 h-4 text-[#08542A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="event-reg-start-date"
                  type="date"
                  value={regStartDate}
                  onChange={(e) => setRegStartDate(e.target.value)}
                  className="w-full h-10 pl-9 pr-2.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 tabular-nums focus:outline-none focus:border-[#08542A]"
                />
              </div>
              <input
                type="time"
                aria-label="Horário de abertura das inscrições"
                value={regStartTime}
                onChange={(e) => setRegStartTime(e.target.value)}
                className="h-10 px-2 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 tabular-nums focus:outline-none focus:border-[#08542A]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="event-reg-end-date"
              className="block text-sm font-bold text-[#08542A] mb-1.5"
            >
              Encerramento das inscrições
            </label>
            <div className="grid grid-cols-[1fr_92px] gap-2">
              <div className="relative">
                <CalendarIcon className="w-4 h-4 text-[#08542A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="event-reg-end-date"
                  type="date"
                  value={regEndDate}
                  onChange={(e) => setRegEndDate(e.target.value)}
                  className="w-full h-10 pl-9 pr-2.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 tabular-nums focus:outline-none focus:border-[#08542A]"
                />
              </div>
              <input
                type="time"
                aria-label="Horário de encerramento das inscrições"
                value={regEndTime}
                onChange={(e) => setRegEndTime(e.target.value)}
                className="h-10 px-2 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 tabular-nums focus:outline-none focus:border-[#08542A]"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-4">
          <div>
            <label
              htmlFor="event-location"
              className="block text-sm font-bold text-[#08542A] mb-1.5"
            >
              Local
            </label>
            <div className="relative">
              <MapPinIcon className="w-4 h-4 text-[#08542A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="event-location"
                type="text"
                value={local}
                onChange={(e) => setLocal(e.target.value)}
                placeholder="Ex: Biblioteca / Auditório"
                className="w-full h-10 pl-9 pr-3.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#08542A]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="event-vagas"
              className="block text-sm font-bold text-[#08542A] mb-1.5"
            >
              Vagas
            </label>
            <input
              id="event-vagas"
              type="number"
              min={1}
              max={5000}
              value={vagas}
              onChange={(e) => setVagas(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 tabular-nums focus:outline-none focus:border-[#08542A]"
            />
          </div>
        </div>

        {mode === 'edit' && (
          <p className="text-xs text-neutral-500">
            O status do evento é calculado automaticamente pelo servidor com base nas datas
            cadastradas ou em eventual cancelamento.
          </p>
        )}

        <div>
          <label
            htmlFor="event-description"
            className="block text-sm font-bold text-[#08542A] mb-1.5"
          >
            Descrição
          </label>
          <textarea
            id="event-description"
            rows={4}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Descreva do que se trata o evento..."
            className="w-full p-3.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#08542A]"
          />
        </div>

        <div>
          <span className="block text-sm font-bold text-[#08542A] mb-1.5">
            Banner do evento
          </span>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingMain(true);
            }}
            onDragLeave={() => setIsDraggingMain(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingMain(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) {
                readImageFile(
                  dropped,
                  (url, rawFile) => {
                    setBannerUrl(url);
                    setBannerFile(rawFile);
                    setMainError(null);
                  },
                  (msg) => setMainError(msg)
                );
              }
            }}
            className={`rounded-xl border border-dashed p-6 text-center transition-colors ${
              isDraggingMain
                ? 'border-[#08542A] bg-[#ECFDF3]'
                : 'border-[#0E6935]/55 bg-white'
            }`}
          >
            {bannerUrl ? (
              <div className="space-y-3">
                <img
                  src={bannerUrl}
                  alt="Pré-visualização do banner do evento"
                  className="w-full max-h-48 object-cover rounded-lg border border-neutral-200"
                />
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => mainBannerInputRef.current?.click()}
                    className="h-8 px-4 rounded-full bg-[#29B864] hover:bg-[#219A53] text-xs font-semibold text-white"
                  >
                    Trocar imagem
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBannerUrl(undefined);
                      setBannerFile(null);
                    }}
                    className="h-8 px-4 rounded-full bg-[#9E0B0F] hover:bg-[#7F080B] text-xs font-semibold text-white"
                  >
                    Remover
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <ImageIcon className="w-9 h-9 text-neutral-400" />
                <p className="mt-2.5 text-sm font-bold text-[#08542A]">
                  Escolha uma imagem ou arraste aqui
                </p>
                <p className="mt-0.5 text-xs text-neutral-500">jpg, png - até 10MB</p>
                <button
                  type="button"
                  onClick={() => mainBannerInputRef.current?.click()}
                  className="mt-3.5 h-8 px-5 rounded-full bg-[#29B864] hover:bg-[#219A53] text-xs font-semibold text-white transition-colors shadow-xs"
                >
                  Procurar arquivo
                </button>
              </div>
            )}

            <input
              ref={mainBannerInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  readImageFile(
                    file,
                    (url, rawFile) => {
                      setBannerUrl(url);
                      setBannerFile(rawFile);
                      setMainError(null);
                    },
                    (msg) => setMainError(msg)
                  );
                }
              }}
            />
          </div>
        </div>

        <div className="rounded-xl bg-[#F2F3F2] border border-neutral-200 px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#08542A]">
              Este evento terá atividades?
            </p>
            <p className="text-xs text-neutral-600 mt-0.5">
              Permite que participantes se inscrevam em atividades que compõem este evento.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={hasActivities}
            aria-label="Este evento terá atividades?"
            onClick={() => setHasActivities((prev) => !prev)}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B532B] ${
              hasActivities ? 'bg-[#29B864]' : 'bg-neutral-800'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                hasActivities ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {!hasActivities ? (
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setConfirmDiscardOpen(true)}
              className="h-9 px-5 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-9 px-5 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
            >
              {isSubmitting ? (
                <SpinnerIcon className="w-4 h-4" />
              ) : (
                <ArrowUpRightIcon className="w-4 h-4" />
              )}
              <span>
                {isSubmitting
                  ? 'Salvando...'
                  : mode === 'create'
                    ? 'Publicar evento'
                    : 'Salvar alterações'}
              </span>
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setConfirmDiscardOpen(true)}
              className="h-9 px-5 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors shadow-xs"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() =>
                activityBoxRef.current?.scrollIntoView({ behavior: 'smooth' })
              }
              className="h-9 px-5 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
            >
              <PlusCircleIcon className="w-4 h-4" />
              <span>Criar atividade</span>
            </button>
          </div>
        )}

        {hasActivities && (
          <div className="space-y-4 pt-2">
            {subeventos.length > 0 && (
              <div className="rounded-xl border border-[#0E6935]/35 bg-[#F4F8F5] p-4 space-y-2.5">
                <h2 className="text-sm font-bold text-[#08542A]">
                  Atividades adicionadas ({subeventos.length})
                </h2>
                <div className="space-y-2">
                  {subeventos.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-xl bg-white border border-neutral-200 p-3 flex items-center justify-between gap-3 shadow-2xs"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#08542A] truncate">
                          {sub.titulo}
                        </p>
                        <p className="text-xs text-neutral-600 tabular-nums truncate">
                          {sub.tipo ? `${sub.tipo} · ` : ''}
                          {formatEventSchedule(sub)} · {sub.local} · {sub.vagas} vagas
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditSubEvent(sub)}
                          aria-label={`Editar atividade ${sub.titulo}`}
                          className="p-1.5 rounded-lg text-[#08542A] hover:bg-[#ECFDF3]"
                        >
                          <EditIcon className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSubEvent(sub.id)}
                          aria-label={`Remover atividade ${sub.titulo}`}
                          className="p-1.5 rounded-lg text-[#9E0B0F] hover:bg-red-50"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <section
              ref={activityBoxRef}
              className="rounded-2xl border border-[#0E6935]/60 bg-white p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#08542A]">
                  {editingSubId ? 'Editar atividade' : 'Adicionar atividades'}
                </h2>
                {editingSubId && (
                  <button
                    type="button"
                    onClick={resetSubForm}
                    className="text-xs font-semibold text-[#9E0B0F] hover:underline"
                  >
                    Cancelar edição
                  </button>
                )}
              </div>

              {subError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-center gap-2"
                >
                  <AlertCircleIcon className="w-4 h-4 shrink-0" />
                  <span>{subError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-4">
                <div>
                  <label
                    htmlFor="sub-title"
                    className="block text-sm font-bold text-[#08542A] mb-1.5"
                  >
                    Título
                  </label>
                  <input
                    id="sub-title"
                    type="text"
                    value={subTitulo}
                    onChange={(e) => setSubTitulo(e.target.value)}
                    placeholder="Ex: Mesa redonda"
                    className="w-full h-10 px-3.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-[#08542A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sub-type"
                    className="block text-sm font-bold text-[#08542A] mb-1.5"
                  >
                    Tipo
                  </label>
                  <input
                    id="sub-type"
                    type="text"
                    value={subTipo}
                    onChange={(e) => setSubTipo(e.target.value)}
                    placeholder="Ex: Minicurso"
                    className="w-full h-10 px-3.5 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="sub-start-date"
                    className="block text-sm font-bold text-[#08542A] mb-1.5"
                  >
                    Data de início
                  </label>
                  <div className="grid grid-cols-[1fr_88px] gap-2">
                    <div className="relative">
                      <CalendarIcon className="w-4 h-4 text-[#08542A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="sub-start-date"
                        type="date"
                        value={subDataInicio}
                        onChange={(e) => setSubDataInicio(e.target.value)}
                        className="w-full h-10 pl-9 pr-2 rounded-lg border border-[#0E6935]/60 bg-white text-sm tabular-nums focus:outline-none focus:border-[#08542A]"
                      />
                    </div>
                    <input
                      type="time"
                      aria-label="Horário inicial da atividade"
                      value={subHoraInicio}
                      onChange={(e) => setSubHoraInicio(e.target.value)}
                      className="h-10 px-2 rounded-lg border border-[#0E6935]/60 bg-white text-sm tabular-nums focus:outline-none focus:border-[#08542A]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="sub-end-date"
                    className="block text-sm font-bold text-[#08542A] mb-1.5"
                  >
                    Data de término
                  </label>
                  <div className="grid grid-cols-[1fr_88px] gap-2">
                    <div className="relative">
                      <CalendarIcon className="w-4 h-4 text-[#08542A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="sub-end-date"
                        type="date"
                        value={subDataFim}
                        onChange={(e) => setSubDataFim(e.target.value)}
                        className="w-full h-10 pl-9 pr-2 rounded-lg border border-[#0E6935]/60 bg-white text-sm tabular-nums focus:outline-none focus:border-[#08542A]"
                      />
                    </div>
                    <input
                      type="time"
                      aria-label="Horário final da atividade"
                      value={subHoraFim}
                      onChange={(e) => setSubHoraFim(e.target.value)}
                      className="h-10 px-2 rounded-lg border border-[#0E6935]/60 bg-white text-sm tabular-nums focus:outline-none focus:border-[#08542A]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_105px] gap-4">
                <div>
                  <label
                    htmlFor="sub-location"
                    className="block text-sm font-bold text-[#08542A] mb-1.5"
                  >
                    Local
                  </label>
                  <div className="relative">
                    <MapPinIcon className="w-4 h-4 text-[#08542A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="sub-location"
                      type="text"
                      value={subLocal}
                      onChange={(e) => setSubLocal(e.target.value)}
                      placeholder="Ex: Biblioteca"
                      className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm placeholder:text-neutral-400 focus:outline-none focus:border-[#08542A]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="sub-vagas"
                    className="block text-sm font-bold text-[#08542A] mb-1.5"
                  >
                    Vagas
                  </label>
                  <input
                    id="sub-vagas"
                    type="number"
                    min={1}
                    max={1000}
                    value={subVagas}
                    onChange={(e) => setSubVagas(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm tabular-nums focus:outline-none focus:border-[#08542A]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="sub-desc"
                  className="block text-sm font-bold text-[#08542A] mb-1.5"
                >
                  Descrição
                </label>
                <textarea
                  id="sub-desc"
                  rows={3}
                  value={subDescricao}
                  onChange={(e) => setSubDescricao(e.target.value)}
                  placeholder="Descreva do que se trata a atividade..."
                  className="w-full p-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm placeholder:text-neutral-400 focus:outline-none focus:border-[#08542A]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetSubForm}
                  className="h-9 px-4 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] text-white text-xs font-semibold transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleAddOrUpdateSubEvent}
                  className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                >
                  <PlusCircleIcon className="w-4 h-4" />
                  <span>{editingSubId ? 'Atualizar' : 'Adicionar'}</span>
                </button>
              </div>
            </section>

            <div className="flex items-center justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-10 px-6 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 shadow-xs"
              >
                {isSubmitting ? (
                  <SpinnerIcon className="w-4 h-4" />
                ) : (
                  <ArrowUpRightIcon className="w-4 h-4" />
                )}
                <span>
                  {isSubmitting
                    ? 'Salvando...'
                    : mode === 'create'
                      ? 'Publicar evento'
                      : 'Salvar alterações'}
                </span>
              </button>
            </div>
          </div>
        )}
      </form>

      <ConfirmModal
        open={confirmPublishOpen}
        title="Deseja publicar esse evento?"
        onCancel={() => setConfirmPublishOpen(false)}
        onConfirm={() => {
          setConfirmPublishOpen(false);
          if (pendingPayload) {
            void onSubmit(pendingPayload);
          }
        }}
      />

      <ConfirmModal
        open={confirmDiscardOpen}
        title="Deseja descartar esse evento?"
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onCancel();
        }}
      />
    </div>
  );
};
