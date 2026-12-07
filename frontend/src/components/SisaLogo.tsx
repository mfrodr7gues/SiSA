import React from 'react';

interface LogoProps {
  className?: string;
}

/**
 * Emblema institucional do SiSA (Ágora + Livro + Arco IFCE Vermelho e Verde)
 * utilizando a imagem oficial enviada pelo usuário.
 */
export const AgoraEmblem: React.FC<{ size?: number; className?: string }> = ({
  size = 64,
  className = '',
}) => {
  return (
    <img
      src="/assets/sisa-logo.png"
      alt="Logotipo SiSA"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`object-contain mix-blend-multiply select-none ${className}`}
      draggable={false}
    />
  );
};

/**
 * Wordmark "SiSA" com capelo acadêmico sobre a letra "i",
 * utilizado nos cartões de Recuperação de Senha e cabeçalhos.
 */
export const SisaWordmark: React.FC<{ height?: number; className?: string }> = ({
  height = 44,
  className = '',
}) => {
  const width = Math.round(height * 3.15);
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 190 60"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="SiSA"
    >
      {/* Letra S */}
      <text
        x="8"
        y="52"
        fill="#044722"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"
        fontWeight="800"
        fontSize="50"
        letterSpacing="-1"
      >
        S
      </text>

      {/* Haste da letra i */}
      <rect x="49.5" y="23.5" width="9.8" height="28.5" rx="1.2" fill="#044722" />

      {/* Capelo acadêmico (mortarboard) inclinado sobre o i */}
      <g transform="translate(38, 4) rotate(-9 16 10)">
        <polygon points="16,2 31,8.5 16,15 1,8.5" fill="#044722" />
        <path
          d="M8.5 11.8V16.2C8.5 17.8 11.9 19.2 16 19.2C20.1 19.2 23.5 17.8 23.5 16.2V11.8L16 15L8.5 11.8Z"
          fill="#0B5C2E"
        />
        {/* Tassel (pingente do capelo) */}
        <path
          d="M28.5 8.8V15.8"
          stroke="#044722"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="28.5" cy="16.8" r="1.7" fill="#044722" />
      </g>

      {/* Segundo S e A */}
      <text
        x="67"
        y="52"
        fill="#044722"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif"
        fontWeight="800"
        fontSize="50"
        letterSpacing="-1"
      >
        SA
      </text>
    </svg>
  );
};

/**
 * Marca Institucional Completa (Emblema Ágora + Divisor + SiSA)
 * exibida no painel esquerdo da tela de Login.
 */
export const SisaInstitutionalLockup: React.FC<LogoProps> = ({ className = '' }) => {
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      <div className="flex items-center justify-center gap-4 sm:gap-5">
        <AgoraEmblem size={80} className="shrink-0" />
        <div className="h-14 w-[1.5px] bg-[#044722]/75 shrink-0" aria-hidden="true" />
        <SisaWordmark height={54} className="shrink-0" />
      </div>
      <p className="mt-5 max-w-[330px] text-sm sm:text-[15px] leading-relaxed font-medium text-[#044722]">
        Sistema de gerenciamento de eventos acadêmicos e científicos do IFCE Campus Cedro.
      </p>
    </div>
  );
};

/**
 * Marca horizontal compacta para a barra lateral do portal autenticado,
 * com suporte ao modo recolhido (apenas emblema Ágora).
 */
export const SisaSidebarLogo: React.FC<{ collapsed?: boolean; className?: string }> = ({
  collapsed = false,
  className = '',
}) => {
  if (collapsed) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        <AgoraEmblem size={36} />
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <AgoraEmblem size={38} className="shrink-0" />
      <div className="h-7 w-[1.5px] bg-[#0E6935]/45 shrink-0" aria-hidden="true" />
      <SisaWordmark height={26} className="shrink-0" />
    </div>
  );
};
