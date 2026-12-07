
import React, { useState } from 'react';
import {
  MailIcon as Mail,
  UserIcon as User,
  LockIcon as Lock,
  EyeIcon as Eye,
  EyeOffIcon as EyeOff,
  AlertCircleIcon as AlertCircle,
  CheckCircleIcon as CheckCircle2,
  SpinnerIcon as Loader2,
  AwardIcon as Award,
} from '../NativeIcons';
import { AccessProfile, UserAccount } from '../../types/auth';
import { ApiError, authApi } from '../../api';
import { SisaInstitutionalLockup } from '../SisaLogo';
import { CertificateValidationModal } from '../CertificateValidationModal';

interface LoginScreenProps {
  initialIdentifier?: string;
  initialProfile?: AccessProfile;
  bannerFeedback?: string | null;
  onClearBanner?: () => void;
  onLoginSuccess: (user: UserAccount) => void;
  onNavigateRecovery: (prefillEmail?: string) => void;
  onNavigateRegister: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SIAPE_REGEX = /^\d{6,10}$/;

export const LoginScreen: React.FC<LoginScreenProps> = ({
  initialIdentifier = '',
  initialProfile = AccessProfile.PARTICIPANTE,
  bannerFeedback = null,
  onClearBanner,
  onLoginSuccess,
  onNavigateRecovery,
  onNavigateRegister,
}) => {
  const [selectedProfile, setSelectedProfile] = useState<AccessProfile>(initialProfile);
  const [identifier, setIdentifier] = useState<string>(initialIdentifier);
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const [fieldErrors, setFieldErrors] = useState<{
    identifier?: string;
    password?: string;
  }>({});
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isCertValidationOpen, setIsCertValidationOpen] = useState<boolean>(false);

  const isSiapeMode = selectedProfile === AccessProfile.ORGANIZADOR;

  const handleToggleServidorLink = () => {
    const nextProfile = isSiapeMode ? AccessProfile.PARTICIPANTE : AccessProfile.ORGANIZADOR;
    setSelectedProfile(nextProfile);
    setIdentifier('');
    setFieldErrors({});
    setAuthError(null);
    onClearBanner?.();
  };

  const handleIdentifierChange = (value: string) => {
    if (isSiapeMode) {
      const digitsOnly = value.replace(/\D/g, '').slice(0, 10);
      setIdentifier(digitsOnly);
    } else {
      setIdentifier(value);
    }

    if (fieldErrors.identifier) {
      setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
    }
    if (authError) setAuthError(null);
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({ ...prev, password: undefined }));
    }
    if (authError) setAuthError(null);
  };

  const validateFields = (): boolean => {
    const errors: { identifier?: string; password?: string } = {};
    const trimmedIdentifier = identifier.trim();

    if (!trimmedIdentifier) {
      errors.identifier = isSiapeMode
        ? 'Informe o seu número de matrícula SIAPE.'
        : 'Informe o e-mail cadastrado na plataforma.';
    } else if (isSiapeMode && !SIAPE_REGEX.test(trimmedIdentifier)) {
      errors.identifier = 'O número do SIAPE deve conter apenas dígitos numéricos.';
    } else if (!isSiapeMode && !EMAIL_REGEX.test(trimmedIdentifier)) {
      errors.identifier = 'Digite um endereço de e-mail válido (ex.: nome@ifce.edu.br).';
    }

    if (!password) {
      errors.password = 'Informe a sua senha de acesso.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    onClearBanner?.();

    if (!validateFields()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authApi.login({
        identifier: identifier.trim(),
        password,
      });
      onLoginSuccess(result.user);
    } catch (err) {
      if (err instanceof ApiError) {
        const nextFieldErrors: { identifier?: string; password?: string } = {};
        if (err.fieldErrors.identifier) nextFieldErrors.identifier = err.fieldErrors.identifier;
        if (err.fieldErrors.password) nextFieldErrors.password = err.fieldErrors.password;
        if (Object.keys(nextFieldErrors).length > 0) {
          setFieldErrors(nextFieldErrors);
        }
        setAuthError(err.message);
      } else {
        setAuthError('Não foi possível autenticar no momento. Tente novamente.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-2 bg-white">
      <aside className="bg-[#F5F5F5] flex flex-col items-center justify-center px-6 py-12 sm:py-16 lg:p-16">
        <SisaInstitutionalLockup />
      </aside>

      <main className="bg-white flex flex-col items-center justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="w-full max-w-[430px]">
          <header className="mb-7">
            <h1 className="text-[26px] sm:text-[28px] font-bold tracking-tight text-neutral-950 text-balance">
              Bem-vindo(a) ao SiSA!
            </h1>
            <p className="mt-1 text-[15px] text-neutral-700">
              Acesse a sua conta para continuar.
            </p>
          </header>

          {bannerFeedback && (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#29B864]/40 bg-[#ECFDF3] px-3.5 py-3 text-sm text-[#044722]"
            >
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#0B6B35]" />
              <span>{bannerFeedback}</span>
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-3 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-sm font-semibold text-neutral-900 mb-1.5"
              >
                {isSiapeMode ? 'SIAPE' : 'E-mail'}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                  {isSiapeMode ? (
                    <User className="w-[18px] h-[18px]" aria-hidden="true" />
                  ) : (
                    <Mail className="w-[18px] h-[18px]" aria-hidden="true" />
                  )}
                </span>
                <input
                  id="login-identifier"
                  name={isSiapeMode ? 'siape' : 'email'}
                  type={isSiapeMode ? 'text' : 'email'}
                  inputMode={isSiapeMode ? 'numeric' : 'email'}
                  autoComplete={isSiapeMode ? 'username' : 'email'}
                  value={identifier}
                  onChange={(e) => handleIdentifierChange(e.target.value)}
                  placeholder={isSiapeMode ? 'Digite seu SIAPE' : 'Digite seu e-mail'}
                  aria-invalid={Boolean(fieldErrors.identifier)}
                  aria-describedby={fieldErrors.identifier ? 'identifier-error' : undefined}
                  className={`w-full h-11 pl-10 pr-4 text-sm rounded-xl border bg-white text-neutral-900 placeholder:text-neutral-500 transition-colors focus:outline-none focus:ring-2 ${
                    isSiapeMode ? 'font-mono tabular-nums tracking-wide' : ''
                  } ${
                    fieldErrors.identifier
                      ? 'border-red-500 focus:border-red-600 focus:ring-red-600/20'
                      : 'border-[#165B33]/75 hover:border-[#044722] focus:border-[#044722] focus:ring-[#29B864]/25'
                  }`}
                />
              </div>
              {fieldErrors.identifier && (
                <p
                  id="identifier-error"
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.identifier}</span>
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-semibold text-neutral-900 mb-1.5"
              >
                Senha
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                  <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
                </span>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => handlePasswordChange(e.target.value)}
                  placeholder="Digite sua senha"
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                  className={`w-full h-11 pl-10 pr-11 text-sm rounded-xl border bg-white text-neutral-900 placeholder:text-neutral-500 transition-colors focus:outline-none focus:ring-2 ${
                    fieldErrors.password
                      ? 'border-red-500 focus:border-red-600 focus:ring-red-600/20'
                      : 'border-[#165B33]/75 hover:border-[#044722] focus:border-[#044722] focus:ring-[#29B864]/25'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#044722]/75 hover:text-[#044722] focus-visible:outline-none"
                >
                  {showPassword ? (
                    <Eye className="w-[18px] h-[18px]" />
                  ) : (
                    <EyeOff className="w-[18px] h-[18px]" />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <p
                  id="password-error"
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fieldErrors.password}</span>
                </p>
              )}

              <div className="mt-2.5 flex items-center justify-between gap-4 text-xs">
                <button
                  type="button"
                  onClick={handleToggleServidorLink}
                  className="font-medium text-[#084724] underline underline-offset-3 hover:text-[#04361A] transition-colors whitespace-nowrap"
                >
                  {isSiapeMode ? 'Não sou servidor!' : 'Sou servidor!'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onNavigateRecovery(!isSiapeMode && EMAIL_REGEX.test(identifier) ? identifier : '')
                  }
                  className="font-medium text-[#084724] underline underline-offset-3 hover:text-[#04361A] transition-colors whitespace-nowrap"
                >
                  Esqueceu sua senha?
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-11 rounded-xl bg-[#29B864] hover:bg-[#229E55] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#044722] disabled:opacity-65"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Autenticando...</span>
                  </>
                ) : (
                  <span>Entrar</span>
                )}
              </button>
            </div>
          </form>

          <div className="my-6 flex items-center gap-3" aria-hidden="true">
            <div className="h-px flex-1 bg-neutral-300" />
            <span className="text-xs font-semibold text-neutral-700">Ou</span>
            <div className="h-px flex-1 bg-neutral-300" />
          </div>

          <div className="text-center space-y-1.5">
            <p className="text-xs text-neutral-700">Não tem uma conta?</p>
            <button
              type="button"
              onClick={onNavigateRegister}
              className="text-sm font-semibold text-[#084724] underline underline-offset-4 hover:text-[#04361A] transition-colors whitespace-nowrap"
            >
              Cadastre-se
            </button>
          </div>

          <div className="mt-7 pt-5 border-t border-neutral-200 flex justify-center">
            <button
              type="button"
              onClick={() => setIsCertValidationOpen(true)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#084724] hover:text-[#04361A] px-3 py-2 rounded-lg hover:bg-[#ECFDF3] transition-colors"
            >
              <Award className="w-4 h-4" />
              <span>Validar autenticidade de certificado</span>
            </button>
          </div>
        </div>
      </main>

      {isCertValidationOpen && (
        <CertificateValidationModal onClose={() => setIsCertValidationOpen(false)} />
      )}
    </div>
  );
};
