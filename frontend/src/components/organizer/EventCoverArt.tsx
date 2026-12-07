import React from 'react';
import { BannerTheme, EventStatus } from '../../types/events';

interface StatusLabelProps {
  status: EventStatus;
  isSoldOut?: boolean;
  className?: string;
}

/**
 * Etiqueta de status fiel às cores das capturas de alta fidelidade:
 * - Em breve: Dourado/Amarelo (#F5B700)
 * - Inscrições abertas: Verde (#29B864)
 * - Esgotado: Laranja (#E88310)
 * - Encerrado: Cinza (#9CA3AF)
 * - Cancelado: Vermelho (#9E0B0F)
 */
export const StatusLabel: React.FC<StatusLabelProps> = ({
  status,
  isSoldOut = false,
  className = '',
}) => {
  const showSoldOut =
    isSoldOut &&
    status !== EventStatus.ENCERRADO &&
    status !== EventStatus.CANCELADO;

  if (showSoldOut) {
    return (
      <span
        className={`inline-flex items-center px-3 py-0.5 rounded-full text-[11px] font-bold tracking-tight whitespace-nowrap shadow-xs bg-[#E88310] text-white ${className}`}
      >
        Esgotado
      </span>
    );
  }

  const stylesByStatus: Record<EventStatus, string> = {
    [EventStatus.EM_BREVE]: 'bg-[#F0B429] text-neutral-950',
    [EventStatus.INSCRICOES_ABERTAS]: 'bg-[#29B864] text-white',
    [EventStatus.EM_ANDAMENTO]: 'bg-[#0E7490] text-white',
    [EventStatus.ENCERRADO]: 'bg-[#9CA3AF] text-white',
    [EventStatus.CANCELADO]: 'bg-[#9E0B0F] text-white',
  };

  return (
    <span
      className={`inline-flex items-center px-3 py-0.5 rounded-full text-[11px] font-bold tracking-tight whitespace-nowrap shadow-xs ${stylesByStatus[status]} ${className}`}
    >
      {status}
    </span>
  );
};

interface AvatarBadgeProps {
  name: string;
  photoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const AVATAR_COLORS = [
  '#7C3AED',
  '#EAB308',
  '#5C4033',
  '#0284C7',
  '#16A34A',
  '#0B532B',
  '#B91C1C',
];

export const OrganizerAvatar: React.FC<AvatarBadgeProps> = ({
  name,
  photoUrl,
  size = 'sm',
  className = '',
}) => {
  const initial = (name.trim()[0] || 'S').toUpperCase();
  const colorIndex =
    name.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    AVATAR_COLORS.length;
  const bg = AVATAR_COLORS[colorIndex];

  const sizeClass =
    size === 'xs'
      ? 'w-5 h-5 text-[10px]'
      : size === 'sm'
        ? 'w-6 h-6 text-[11px]'
        : size === 'md'
          ? 'w-9 h-9 text-sm'
          : 'w-28 h-28 text-3xl';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 font-bold text-white select-none ${sizeClass} ${className}`}
      style={photoUrl ? undefined : { backgroundColor: bg }}
    >
      {photoUrl ? (
        <img src={photoUrl} alt={name} className="w-full h-full object-cover" />
      ) : (
        initial
      )}
    </span>
  );
};

interface EventCoverArtProps {
  title: string;
  area?: string;
  bannerUrl?: string;
  theme: BannerTheme;
  status: EventStatus;
  isSoldOut?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const EventCoverArt: React.FC<EventCoverArtProps> = ({
  title,
  area,
  bannerUrl,
  theme,
  status,
  isSoldOut = false,
  className = '',
  size = 'md',
}) => {
  const renderArtwork = () => {
    if (bannerUrl) {
      return (
        <img
          src={bannerUrl}
          alt={`Banner do evento ${title}`}
          className="w-full h-full object-cover"
        />
      );
    }

    if (theme === 'setembro-amarelo') {
      return (
        <svg
          viewBox="0 0 640 260"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
          aria-hidden="true"
        >
          <rect width="640" height="260" fill="#F2C800" />
          <text
            x="64"
            y="138"
            fill="#141414"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
            fontWeight="500"
            fontSize="26"
          >
            Setembro Amarelo.
          </text>
          {/* Laço da campanha */}
          <g transform="translate(308, 42)">
            <path
              d="M42 0 C18 0 8 22 18 46 L68 158 L84 150 L44 58 C34 38 38 22 42 22 C46 22 50 38 40 58 L0 150 L16 158 L66 46 C76 22 66 0 42 0 Z"
              fill="#111111"
            />
          </g>
          <text
            x="412"
            y="118"
            fill="#141414"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
            fontWeight="600"
            fontSize="36"
          >
            Toda vida
          </text>
          <text
            x="412"
            y="158"
            fill="#141414"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
            fontWeight="800"
            fontSize="38"
          >
            importa.
          </text>
        </svg>
      );
    }

    if (theme === 'diversidade') {
      return (
        <svg
          viewBox="0 0 640 260"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
          aria-hidden="true"
        >
          <rect y="0" width="640" height="44" fill="#E40303" />
          <rect y="44" width="640" height="43" fill="#FF8C00" />
          <rect y="87" width="640" height="43" fill="#FFED00" />
          <rect y="130" width="640" height="43" fill="#008026" />
          <rect y="173" width="640" height="43" fill="#004DFF" />
          <rect y="216" width="640" height="44" fill="#750787" />
          <rect width="640" height="260" fill="#000000" fillOpacity="0.22" />
          <circle cx="145" cy="130" r="95" fill="#FFFFFF" fillOpacity="0.16" />
          <circle cx="510" cy="120" r="110" fill="#FFFFFF" fillOpacity="0.14" />
          <rect
            x="110"
            y="78"
            width="420"
            height="104"
            rx="18"
            fill="#0F172A"
            fillOpacity="0.72"
          />
          <text
            x="320"
            y="124"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
            fontWeight="800"
            fontSize="26"
          >
            DIVERSIDADE &amp; INCLUSÃO
          </text>
          <text
            x="320"
            y="156"
            textAnchor="middle"
            fill="#FDE047"
            fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
            fontWeight="700"
            fontSize="14"
            letterSpacing="1.5"
          >
            NUGEDS · IFCE CAMPUS CEDRO
          </text>
        </svg>
      );
    }

    if (theme === 'calculo') {
      return (
        <svg
          viewBox="0 0 640 260"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full"
          aria-hidden="true"
        >
          <rect width="640" height="260" fill="#FFFFFF" />
          {/* Eixos cartesianos */}
          <line x1="125" y1="220" x2="540" y2="220" stroke="#1F2937" strokeWidth="2.8" />
          <line x1="150" y1="24" x2="150" y2="240" stroke="#1F2937" strokeWidth="2.8" />
          <polygon points="150,18 144,30 156,30" fill="#1F2937" />
          <polygon points="548,220 536,214 536,226" fill="#1F2937" />
          {/* Área sob a curva */}
          <path
            d="M210 220 L210 92 Q285 162 430 182 L430 220 Z"
            fill="#0B532B"
            fillOpacity="0.14"
          />
          {/* Curva exponencial/racional f(x) */}
          <path
            d="M170 42 Q225 162 495 190"
            fill="none"
            stroke="#111827"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <line
            x1="210"
            y1="92"
            x2="210"
            y2="220"
            stroke="#374151"
            strokeWidth="2"
            strokeDasharray="5 4"
          />
          <line
            x1="430"
            y1="182"
            x2="430"
            y2="220"
            stroke="#374151"
            strokeWidth="2"
            strokeDasharray="5 4"
          />
          <text x="205" y="238" fill="#111827" fontFamily="Georgia, serif" fontSize="18">
            a
          </text>
          <text x="425" y="238" fill="#111827" fontFamily="Georgia, serif" fontSize="18">
            b
          </text>
          <text x="530" y="242" fill="#111827" fontFamily="Georgia, serif" fontSize="18">
            x
          </text>
          <text x="130" y="34" fill="#111827" fontFamily="Georgia, serif" fontSize="18">
            y
          </text>
          <text
            x="335"
            y="108"
            fill="#08542A"
            fontFamily="Georgia, serif"
            fontStyle="italic"
            fontSize="26"
            fontWeight="700"
          >
            ∫ f(x) dx = A
          </text>
        </svg>
      );
    }

    // Temas institucionais verdes padrão IFCE
    const gradients: Record<string, [string, string, string]> = {
      emerald: ['#044C23', '#0D7A3E', '#29B864'],
      forest: ['#033A1B', '#08542A', '#15803D'],
      teal: ['#064E46', '#0F766E', '#14B8A6'],
      sage: ['#1B4332', '#2D6A4F', '#52B788'],
      slate: ['#1E3A34', '#2F5249', '#4A7C6F'],
    };
    const [from, mid, accent] = gradients[theme] ?? gradients.emerald;

    return (
      <div
        className="w-full h-full relative flex items-center justify-center px-5"
        style={{ background: `linear-gradient(135deg, ${from} 0%, ${mid} 100%)` }}
      >
        <svg
          viewBox="0 0 400 180"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full opacity-25"
          aria-hidden="true"
        >
          <circle cx="345" cy="145" r="95" fill="none" stroke={accent} strokeWidth="2" />
          <circle cx="345" cy="145" r="62" fill="none" stroke="#FFFFFF" strokeWidth="1.2" />
          <path d="M0 155 Q 130 95 250 140 T 410 100" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
        <div className="relative z-10 text-center">
          <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-200">
            {area || 'IFCE Campus Cedro'}
          </p>
          {size !== 'sm' && (
            <p className="mt-1 text-base sm:text-xl font-extrabold text-white line-clamp-2 max-w-md">
              {title}
            </p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`relative w-full overflow-hidden select-none bg-[#DCE4DF] ${className}`}
    >
      {renderArtwork()}

      {/* Tag de status no canto superior direito */}
      <div className="absolute top-2.5 right-2.5 z-20">
        <StatusLabel status={status} isSoldOut={isSoldOut} />
      </div>
    </div>
  );
};
