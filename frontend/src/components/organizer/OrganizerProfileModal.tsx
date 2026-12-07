import React from 'react';
import {
  CalendarIcon,
  CloseIcon,
  MailIcon,
  MapPinIcon,
  ShieldIcon,
  UserCircleIcon,
} from '../NativeIcons';
import { ScientificEvent } from '../../types/events';
import { formatEventSchedule } from '../../api/mappers';
import { StatusLabel } from './EventCoverArt';

interface OrganizerProfileModalProps {
  organizerName: string;
  organizerEmail: string;
  organizerArea: string;
  organizerBio: string;
  organizerPhotoUrl?: string;
  eventsByOrganizer: ScientificEvent[];
  onClose: () => void;
  onSelectEvent: (eventId: string) => void;
}

export const OrganizerProfileModal: React.FC<OrganizerProfileModalProps> = ({
  organizerName,
  organizerEmail,
  organizerArea,
  organizerBio,
  organizerPhotoUrl,
  eventsByOrganizer,
  onClose,
  onSelectEvent,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="organizer-public-profile-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl border border-neutral-200 shadow-xl overflow-hidden max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between bg-[#F7F8F7]">
          <h2
            id="organizer-public-profile-title"
            className="text-base font-bold text-neutral-950"
          >
            Perfil do Organizador
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar perfil do organizador"
            className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-200/70 hover:text-neutral-900 transition-colors"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-16 h-16 rounded-full border-2 border-[#0B532B]/25 bg-[#F2F5F3] flex items-center justify-center overflow-hidden shrink-0">
              {organizerPhotoUrl ? (
                <img
                  src={organizerPhotoUrl}
                  alt={organizerName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserCircleIcon className="w-10 h-10 text-[#084724]" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold text-neutral-950">{organizerName}</h3>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#ECFDF3] border border-[#0E6935]/30 text-[11px] font-bold text-[#084724] tracking-wide">
                  <ShieldIcon className="w-3 h-3" />
                  ORGANIZADOR
                </span>
              </div>
              <p className="mt-1 text-xs font-medium text-[#084724]">{organizerArea}</p>
              {organizerEmail && (
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-neutral-600">
                  <MailIcon className="w-3.5 h-3.5 text-neutral-500" />
                  {organizerEmail}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-[#F4F5F4] border border-neutral-200 p-4">
            <h4 className="text-xs font-bold text-neutral-800 uppercase tracking-wide">
              Apresentação
            </h4>
            <p className="mt-1.5 text-sm text-neutral-700 leading-relaxed">
              {organizerBio}
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-sm font-bold text-neutral-900">
                Eventos organizados no campus
              </h4>
              <span className="text-xs text-neutral-500 tabular-nums">
                {eventsByOrganizer.length}{' '}
                {eventsByOrganizer.length === 1 ? 'evento' : 'eventos'}
              </span>
            </div>

            {eventsByOrganizer.length === 0 ? (
              <p className="text-sm text-neutral-600 py-4 text-center rounded-xl border border-dashed border-neutral-300">
                Nenhum evento público registrado para este organizador.
              </p>
            ) : (
              <div className="space-y-2">
                {eventsByOrganizer.map((evt) => (
                  <button
                    key={evt.id}
                    type="button"
                    onClick={() => {
                      onSelectEvent(evt.id);
                      onClose();
                    }}
                    className="w-full text-left p-3.5 rounded-xl border border-neutral-200 hover:border-[#0B532B]/50 hover:bg-[#F7FAF8] transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-sm font-bold text-neutral-900 leading-snug">
                        {evt.titulo}
                      </span>
                      <StatusLabel status={evt.status} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <CalendarIcon className="w-3.5 h-3.5 text-neutral-400" />
                        {formatEventSchedule(evt)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPinIcon className="w-3.5 h-3.5 text-neutral-400" />
                        {evt.local}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
