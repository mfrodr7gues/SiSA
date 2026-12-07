
import React from 'react';
import {
  CalendarIcon,
  ChevronRightIcon,
  ClockIcon,
  MapPinIcon,
  RefreshIcon,
  UsersIcon,
} from '../NativeIcons';
import {
  EnrollmentStatus,
  EventStatus,
  ScientificEvent,
  SubEvent,
} from '../../types/events';
import { formatEventSchedule } from '../../api/mappers';
import { EventCoverArt, OrganizerAvatar } from './EventCoverArt';

interface EventGridCardProps {
  event: ScientificEvent;
  isOwnedByCurrentUser?: boolean;
  isEnrolled?: boolean;
  onViewDetails: (eventId: string) => void;
  onOpenOrganizer?: (event: ScientificEvent) => void;
}

export const EventGridCard: React.FC<EventGridCardProps> = ({
  event,
  onViewDetails,
  onOpenOrganizer,
}) => {
  const inlineActive = event.inscricoes.filter(
    (i) => i.status === EnrollmentStatus.CONFIRMADA
  ).length;
  const activeCount = event.vagasOcupadas ?? inlineActive;
  const isSoldOut = event.vagas > 0 && activeCount >= event.vagas;
  const fillPercent =
    event.vagas > 0 ? Math.min(100, Math.round((activeCount / event.vagas) * 100)) : 0;

  return (
    <article className="bg-white rounded-2xl border border-neutral-200/90 shadow-sm hover:shadow-md hover:border-[#0E6935]/40 overflow-hidden flex flex-col transition-all">
      <button
        type="button"
        onClick={() => onViewDetails(event.id)}
        className="text-left focus-visible:outline-2 focus-visible:outline-[#0B532B]"
        aria-label={`Ver detalhes do evento ${event.titulo}`}
      >
        <EventCoverArt
          title={event.titulo}
          area={event.tipo || event.area}
          bannerUrl={event.bannerUrl}
          theme={event.bannerTheme}
          status={event.status}
          isSoldOut={isSoldOut}
          className="h-32 sm:h-36"
          size="md"
        />
      </button>

      <div className="p-4 flex flex-col flex-1">
        <button
          type="button"
          onClick={() => onViewDetails(event.id)}
          className="text-left text-[15px] font-bold text-[#08542A] leading-snug line-clamp-1 hover:underline"
        >
          {event.titulo}
        </button>

        <div className="mt-2 flex items-center gap-2 min-w-0">
          <OrganizerAvatar name={event.organizadorNome} size="xs" />
          {onOpenOrganizer ? (
            <button
              type="button"
              onClick={() => onOpenOrganizer(event)}
              className="text-xs font-semibold text-neutral-800 hover:text-[#08542A] hover:underline truncate text-left"
              title="Visualizar perfil público do organizador"
            >
              {event.organizadorNome}
            </button>
          ) : (
            <span className="text-xs font-semibold text-neutral-800 truncate">
              {event.organizadorNome}
            </span>
          )}
        </div>

        <div className="mt-2.5 space-y-1 text-xs text-neutral-700">
          <div className="flex items-center gap-1.5">
            <CalendarIcon className="w-3.5 h-3.5 text-[#08542A] shrink-0" />
            <span className="tabular-nums truncate">{formatEventSchedule(event)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPinIcon className="w-3.5 h-3.5 text-[#08542A] shrink-0" />
            <span className="truncate">{event.local}</span>
          </div>
        </div>

        <div className="mt-auto pt-3.5">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="inline-flex items-center gap-1.5 text-neutral-700 font-medium">
              <UsersIcon className="w-3.5 h-3.5 text-[#08542A]" />
              Vagas
            </span>
            <span className="tabular-nums font-semibold text-neutral-800">
              {activeCount} / {event.vagas}
            </span>
          </div>
          <div
            className="h-1.5 w-full rounded-full bg-neutral-200 overflow-hidden"
            role="progressbar"
            aria-valuenow={fillPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-[#044C23] transition-all"
              style={{ width: `${fillPercent}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => onViewDetails(event.id)}
            className="mt-3.5 w-full h-9 rounded-full bg-[#29B864] hover:bg-[#219A53] text-xs font-semibold text-white transition-colors whitespace-nowrap shadow-xs"
          >
            Ver detalhes
          </button>
        </div>
      </div>
    </article>
  );
};

interface SubEventGridCardProps {
  subEvent: SubEvent;
  isEnrolled?: boolean;
  canManage?: boolean;
  onSelect: (subEvent: SubEvent) => void;
}

export const SubEventGridCard: React.FC<SubEventGridCardProps> = ({
  subEvent,
  isEnrolled = false,
  onSelect,
}) => {
  const count = subEvent.vagasOcupadas ?? subEvent.inscritosIds.length;
  const isSoldOut = subEvent.vagas > 0 && count >= subEvent.vagas;
  const fillPercent =
    subEvent.vagas > 0 ? Math.min(100, Math.round((count / subEvent.vagas) * 100)) : 0;

  return (
    <article className="bg-white rounded-2xl border border-neutral-200/90 shadow-sm hover:shadow-md hover:border-[#0E6935]/40 overflow-hidden flex flex-col transition-all">
      <button
        type="button"
        onClick={() => onSelect(subEvent)}
        className="text-left focus-visible:outline-2 focus-visible:outline-[#0B532B]"
      >
        <EventCoverArt
          title={subEvent.titulo}
          area="IFCE Campus Cedro"
          bannerUrl={undefined}
          theme="emerald"
          status={subEvent.status}
          isSoldOut={isSoldOut}
          className="h-28"
          size="sm"
        />
      </button>

      <div className="p-4 flex flex-col flex-1">
        <h4 className="text-[15px] font-bold text-[#08542A] leading-snug line-clamp-1">
          {subEvent.titulo}
        </h4>

        <div className="mt-2 flex items-center gap-2">
          <OrganizerAvatar name={subEvent.organizadorNome} size="xs" />
          <span className="text-xs font-semibold text-neutral-800 truncate">
            {subEvent.organizadorNome}
          </span>
          {isEnrolled && (
            <span className="ml-auto text-[10px] font-bold text-[#08542A] bg-[#DCFCE7] px-2 py-0.5 rounded-full shrink-0">
              Inscrito
            </span>
          )}
        </div>

        <div className="mt-2.5 space-y-1 text-xs text-neutral-700">
          <div className="flex items-center gap-1.5">
            <CalendarIcon className="w-3.5 h-3.5 text-[#08542A] shrink-0" />
            <span className="tabular-nums truncate">{formatEventSchedule(subEvent)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <MapPinIcon className="w-3.5 h-3.5 text-[#08542A] shrink-0" />
            <span className="truncate">{subEvent.local}</span>
          </div>
        </div>

        <div className="mt-auto pt-3">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="inline-flex items-center gap-1.5 text-neutral-700 font-medium">
              <UsersIcon className="w-3.5 h-3.5 text-[#08542A]" />
              Vagas
            </span>
            <span className="tabular-nums font-semibold text-neutral-800">
              {count} / {subEvent.vagas}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-neutral-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#044C23]"
              style={{ width: `${fillPercent}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => onSelect(subEvent)}
            className="mt-3 w-full h-9 rounded-full bg-[#29B864] hover:bg-[#219A53] text-xs font-semibold text-white transition-colors whitespace-nowrap shadow-xs"
          >
            Ver detalhes
          </button>
        </div>
      </div>
    </article>
  );
};

interface EventListCardProps {
  event: ScientificEvent;
  variant: 'mine' | 'enrolled';
  registrationStatus?: EnrollmentStatus;
  enrolledSubEventIds?: string[];
  onViewDetails: (eventId: string) => void;
  onOpenOrganizer?: (event: ScientificEvent) => void;
  onCancelEnrollment?: (event: ScientificEvent) => void;
  onReactivateEnrollment?: (event: ScientificEvent) => void;
  onCancelSubEvent?: (eventId: string, subEventId: string) => void;
}

export const EventListCard: React.FC<EventListCardProps> = ({
  event,
  variant,
  registrationStatus = EnrollmentStatus.CONFIRMADA,
  enrolledSubEventIds = [],
  onViewDetails,
  onOpenOrganizer,
  onCancelEnrollment,
  onReactivateEnrollment,
  onCancelSubEvent,
}) => {
  const inlineActive = event.inscricoes.filter(
    (i) => i.status === EnrollmentStatus.CONFIRMADA
  ).length;
  const activeCount = event.vagasOcupadas ?? inlineActive;
  const remaining = Math.max(0, event.vagas - activeCount);
  const isSoldOut = event.vagas > 0 && activeCount >= event.vagas;
  const fillPercent =
    event.vagas > 0 ? Math.min(100, Math.round((activeCount / event.vagas) * 100)) : 0;

  const canModifyEnrollment =
    event.status === EventStatus.EM_BREVE ||
    event.status === EventStatus.INSCRICOES_ABERTAS;

  const isRegistrationCanceled = registrationStatus === EnrollmentStatus.CANCELADA;

  const enrolledSubs = event.subeventos.filter((s) =>
    enrolledSubEventIds.includes(s.id)
  );

  return (
    <article className="bg-white rounded-2xl border border-neutral-200/80 shadow-sm hover:shadow-md p-3.5 sm:p-4 flex flex-col md:flex-row items-stretch gap-4 transition-all">
      <button
        type="button"
        onClick={() => onViewDetails(event.id)}
        className="w-full md:w-64 lg:w-72 shrink-0 rounded-xl overflow-hidden text-left focus-visible:outline-2 focus-visible:outline-[#0B532B]"
        aria-label={`Abrir detalhes de ${event.titulo}`}
      >
        <EventCoverArt
          title={event.titulo}
          area={event.tipo || event.area}
          bannerUrl={event.bannerUrl}
          theme={event.bannerTheme}
          status={event.status}
          isSoldOut={isSoldOut}
          className="h-36 md:h-full min-h-[126px]"
          size="sm"
        />
      </button>

      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5 py-0.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onViewDetails(event.id)}
              className="text-left text-base sm:text-lg font-bold text-[#08542A] hover:underline leading-snug"
            >
              {event.titulo}
            </button>
            {variant === 'enrolled' && isRegistrationCanceled && (
              <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-[#9E0B0F] text-[11px] font-bold">
                Inscrição cancelada
              </span>
            )}
          </div>

          <p className="mt-1 text-xs sm:text-sm text-neutral-600 line-clamp-2 leading-relaxed">
            {event.descricao}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-neutral-700">
          {variant === 'enrolled' && (
            <span className="inline-flex items-center gap-1.5">
              <OrganizerAvatar name={event.organizadorNome} size="xs" />
              {onOpenOrganizer ? (
                <button
                  type="button"
                  onClick={() => onOpenOrganizer(event)}
                  className="font-semibold text-neutral-800 hover:text-[#08542A] hover:underline"
                >
                  {event.organizadorNome}
                </button>
              ) : (
                <span className="font-semibold text-neutral-800">
                  {event.organizadorNome}
                </span>
              )}
            </span>
          )}

          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <CalendarIcon className="w-3.5 h-3.5 text-[#08542A] shrink-0" />
            {formatEventSchedule(event)}
          </span>

          <span className="inline-flex items-center gap-1.5">
            <MapPinIcon className="w-3.5 h-3.5 text-[#08542A] shrink-0" />
            <span className="truncate max-w-[220px]">{event.local}</span>
          </span>

          <span className="inline-flex items-center gap-1.5 tabular-nums font-medium text-neutral-800">
            <UsersIcon className="w-3.5 h-3.5 text-[#08542A] shrink-0" />
            {variant === 'mine' ? (
              <>
                <strong>{activeCount}</strong> de <strong>{event.vagas}</strong> vagas
                preenchidas
              </>
            ) : (
              <>
                <strong>{remaining}</strong>{' '}
                {remaining === 1 ? 'vaga restante' : 'vagas restantes'}
              </>
            )}
          </span>
        </div>

        {variant === 'enrolled' && !isRegistrationCanceled && enrolledSubs.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-neutral-600">
              Atividades:
            </span>
            {enrolledSubs.map((sub) => (
              <span
                key={sub.id}
                className="inline-flex items-center gap-1.5 text-[11px] bg-[#ECFDF3] border border-[#0E6935]/20 text-[#08542A] px-2.5 py-0.5 rounded-full font-medium"
              >
                <span className="max-w-[180px] truncate">{sub.titulo}</span>
                {canModifyEnrollment && onCancelSubEvent && (
                  <button
                    type="button"
                    onClick={() => onCancelSubEvent(event.id, sub.id)}
                    className="text-[#9E0B0F] hover:underline font-bold"
                    title="Cancelar inscrição apenas nesta atividade"
                  >
                    Remover
                  </button>
                )}
              </span>
            ))}
          </div>
        )}

        <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <div className="h-2 flex-1 rounded-full bg-neutral-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#044C23]"
                style={{ width: `${fillPercent}%` }}
              />
            </div>
            <span className="text-xs font-bold text-neutral-700 tabular-nums shrink-0">
              {fillPercent}%
            </span>
          </div>

          {variant === 'enrolled' && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isRegistrationCanceled && onReactivateEnrollment ? (
                <button
                  type="button"
                  disabled={!canModifyEnrollment || isSoldOut}
                  onClick={() => onReactivateEnrollment(event)}
                  className="h-8 px-4 rounded-full bg-[#29B864] hover:bg-[#219A53] disabled:bg-neutral-200 disabled:text-neutral-500 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs"
                >
                  <RefreshIcon className="w-3.5 h-3.5" />
                  <span>Reativar inscrição</span>
                </button>
              ) : (
                onCancelEnrollment && (
                  <button
                    type="button"
                    disabled={!canModifyEnrollment}
                    onClick={() => onCancelEnrollment(event)}
                    title={
                      canModifyEnrollment
                        ? 'Cancelar inscrição'
                        : 'Cancelamento indisponível após o início do evento'
                    }
                    className={`h-8 px-4 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                      canModifyEnrollment
                        ? 'bg-[#9E0B0F] hover:bg-[#7F080B] text-white shadow-xs'
                        : 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                    }`}
                  >
                    Cancelar inscrição
                  </button>
                )
              )}
            </div>
          )}
        </div>
      </div>

      {variant === 'mine' && (
        <div className="hidden md:flex items-center pl-3 border-l border-[#0E6935]/35">
          <button
            type="button"
            onClick={() => onViewDetails(event.id)}
            aria-label={`Abrir detalhes de ${event.titulo}`}
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#08542A] hover:bg-[#DCFCE7] transition-colors"
          >
            <ChevronRightIcon className="w-5 h-5" />
          </button>
        </div>
      )}
    </article>
  );
};
