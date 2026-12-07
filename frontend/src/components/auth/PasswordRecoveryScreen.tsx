
import React, { useEffect, useState } from 'react';
import {
  MailIcon as Mail,
  LockIcon as Lock,
  EyeIcon as Eye,
  EyeOffIcon as EyeOff,
  AlertCircleIcon as AlertCircle,
  CheckCircleIcon as CheckCircle2,
  CheckIcon as Check,
  SpinnerIcon as Loader2,
} from '../NativeIcons';
import { RecoveryStep } from '../../types/auth';
import { ApiError, authApi } from '../../api';
import { SisaWordmark } from '../SisaLogo';

interface PasswordRecoveryScreenProps {
  initialEmail?: string;
  initialStep?: RecoveryStep;
  onBackToLogin: (resetEmail?: string, successMessage?: string) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PasswordRecoveryScreen: React.FC<PasswordRecoveryScreenProps> = ({
  initialEmail = '',
  initialStep = RecoveryStep.EMAIL,
  onBackToLogin,
}) => {
  const [step, setStep] = useState<RecoveryStep>(initialStep);
  const [email, setEmail] = useState<string>(initialEmail);
  const [verificationCode, setVerificationCode] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState<boolean>(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [resendCooldown, setResendCooldown] = useState<number>(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setErrorMessage('Informe o e-mail cadastrado em sua conta.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMessage('Informe um endereço de e-mail válido.');
      return;
    }

    setIsLoading(true);
    try {
      const response = await authApi.requestPasswordRecovery(trimmedEmail);
      setEmail(trimmedEmail);
      setVerificationCode('');
      setResendCooldown(30);
      setStep(RecoveryStep.CODE);
      setInfoMessage(
        response.message ||
          `Se o e-mail ${trimmedEmail} estiver cadastrado, enviaremos um código de verificação.`
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Não foi possível solicitar a recuperação de senha.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || isLoading) return;
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) return;

    setErrorMessage(null);
    setIsLoading(true);
    try {
      const response = await authApi.requestPasswordRecovery(trimmedEmail);
      setVerificationCode('');
      setResendCooldown(30);
      setInfoMessage(
        response.message || 'Um novo código de verificação foi enviado para o seu e-mail.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Falha ao reenviar código de verificação.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const cleanCode = verificationCode.trim();
    if (!cleanCode || cleanCode.length < 4) {
      setErrorMessage('Informe o código de verificação enviado ao seu e-mail.');
      return;
    }

    setIsLoading(true);
    try {
      await authApi.verifyRecoveryCode(email.trim().toLowerCase(), cleanCode);
      setStep(RecoveryStep.NEW_PASSWORD);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Código de verificação inválido ou expirado.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!newPassword) {
      setErrorMessage('Informe a nova senha.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMessage('A nova senha deve conter no mínimo 6 caracteres.');
      return;
    }
    if (!confirmPassword) {
      setErrorMessage('Confirme a sua nova senha.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('As senhas informadas não coincidem. Verifique e tente novamente.');
      return;
    }

    setIsLoading(true);
    try {
      await authApi.resetPassword(
        email.trim().toLowerCase(),
        verificationCode.trim(),
        newPassword
      );
      setStep(RecoveryStep.SUCCESS);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Não foi possível redefinir a senha. Tente novamente.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F5F5F5] flex flex-col items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-[460px] rounded-2xl bg-white shadow-[0_6px_28px_rgba(0,0,0,0.08)] px-6 py-8 sm:px-10 sm:py-10">
        <div className="flex justify-center mb-6">
          <SisaWordmark height={44} />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-3 text-xs sm:text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {infoMessage && !errorMessage && step === RecoveryStep.CODE && (
          <div
            role="status"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#29B864]/35 bg-[#ECFDF3]/70 px-3.5 py-2.5 text-xs text-[#044722]"
          >
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#0B6B35]" />
            <span>{infoMessage}</span>
          </div>
        )}

        {step === RecoveryStep.EMAIL && (
          <form onSubmit={handleSendCode} noValidate>
            <h1 className="text-xl sm:text-[22px] font-bold text-neutral-950 tracking-tight">
              Recuperar senha
            </h1>
            <p className="mt-1.5 text-sm text-neutral-700 leading-relaxed">
              Informe o e-mail da sua conta e enviaremos um código de verificação para redefinir
              sua senha.
            </p>

            <div className="mt-6">
              <label
                htmlFor="recovery-email"
                className="block text-sm font-semibold text-neutral-900 mb-1.5"
              >
                E-mail
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                  <Mail className="w-[18px] h-[18px]" aria-hidden="true" />
                </span>
                <input
                  id="recovery-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Digite seu e-mail"
                  className="w-full h-11 pl-10 pr-4 text-sm rounded-xl border border-[#165B33]/75 bg-white text-neutral-900 placeholder:text-neutral-500 transition-colors hover:border-[#044722] focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-6 w-full h-11 rounded-xl bg-[#29B864] hover:bg-[#229E55] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#044722] disabled:opacity-65"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Enviando código...</span>
                </>
              ) : (
                <span>Enviar código</span>
              )}
            </button>

            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => onBackToLogin()}
                className="text-sm font-semibold text-[#084724] underline underline-offset-4 hover:text-[#04361A] transition-colors whitespace-nowrap"
              >
                Voltar para o login
              </button>
            </div>
          </form>
        )}

        {step === RecoveryStep.CODE && (
          <form onSubmit={handleVerifyCode} noValidate>
            <h1 className="text-xl sm:text-[22px] font-bold text-neutral-950 tracking-tight">
              Verifique seu e-mail
            </h1>
            <p className="mt-1.5 text-sm text-neutral-700 leading-relaxed">
              Digite o código de verificação enviado para{' '}
              <span className="font-semibold text-neutral-900">{email}</span>. O código tem
              validade limitada.
            </p>

            <div className="mt-6">
              <label
                htmlFor="recovery-code-input"
                className="block text-sm font-semibold text-neutral-900 mb-2"
              >
                Código de verificação
              </label>

              <input
                id="recovery-code-input"
                type="text"
                autoComplete="one-time-code"
                value={verificationCode}
                onChange={(e) => {
                  setVerificationCode(e.target.value.replace(/\s+/g, '').slice(0, 16));
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Digite o código recebido"
                className="w-full h-12 px-4 text-center text-lg font-semibold font-mono tabular-nums tracking-[0.22em] rounded-xl border border-[#165B33]/80 bg-white text-neutral-950 placeholder:text-sm placeholder:font-sans placeholder:tracking-normal placeholder:text-neutral-400 transition-colors hover:border-[#044722] focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
              />

              <div className="mt-4 flex items-center justify-between gap-2 text-xs">
                <span className="text-neutral-700">Não recebeu o código?</span>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || isLoading}
                  onClick={handleResendCode}
                  className="font-semibold text-[#084724] underline underline-offset-3 hover:text-[#04361A] disabled:text-neutral-400 disabled:no-underline transition-colors whitespace-nowrap tabular-nums"
                >
                  {resendCooldown > 0
                    ? `Reenviar código (${resendCooldown}s)`
                    : 'Reenviar código'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-6 w-full h-11 rounded-xl bg-[#29B864] hover:bg-[#229E55] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#044722] disabled:opacity-65"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verificando...</span>
                </>
              ) : (
                <span>Verificar</span>
              )}
            </button>

            <div className="mt-6 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setInfoMessage(null);
                  setStep(RecoveryStep.EMAIL);
                }}
                className="text-sm font-semibold text-neutral-900 underline underline-offset-4 hover:text-[#084724] transition-colors whitespace-nowrap"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => onBackToLogin()}
                className="text-xs font-medium text-[#084724] hover:text-[#04361A] transition-colors whitespace-nowrap"
              >
                Voltar para o login
              </button>
            </div>
          </form>
        )}

        {step === RecoveryStep.NEW_PASSWORD && (
          <form onSubmit={handleResetPassword} noValidate>
            <h1 className="text-xl sm:text-[22px] font-bold text-neutral-950 tracking-tight">
              Definição de nova senha
            </h1>
            <p className="mt-1.5 text-sm text-neutral-700 leading-relaxed">
              Defina uma nova senha para sua conta.
            </p>

            <div className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="recovery-new-password"
                  className="block text-sm font-semibold text-neutral-900 mb-1.5"
                >
                  Nova senha
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                    <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
                  </span>
                  <input
                    id="recovery-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Digite sua nova senha"
                    className="w-full h-11 pl-10 pr-11 text-sm rounded-xl border border-[#165B33]/75 bg-white text-neutral-900 placeholder:text-neutral-500 transition-colors hover:border-[#044722] focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Ocultar nova senha' : 'Mostrar nova senha'}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#044722]/75 hover:text-[#044722]"
                  >
                    {showNewPassword ? (
                      <Eye className="w-[18px] h-[18px]" />
                    ) : (
                      <EyeOff className="w-[18px] h-[18px]" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="recovery-confirm-password"
                  className="block text-sm font-semibold text-neutral-900 mb-1.5"
                >
                  Confirmar nova senha
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                    <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
                  </span>
                  <input
                    id="recovery-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Confirme sua nova senha"
                    className="w-full h-11 pl-10 pr-11 text-sm rounded-xl border border-[#165B33]/75 bg-white text-neutral-900 placeholder:text-neutral-500 transition-colors hover:border-[#044722] focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? 'Ocultar confirmação de senha'
                        : 'Mostrar confirmação de senha'
                    }
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#044722]/75 hover:text-[#044722]"
                  >
                    {showConfirmPassword ? (
                      <Eye className="w-[18px] h-[18px]" />
                    ) : (
                      <EyeOff className="w-[18px] h-[18px]" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="mt-6 w-full h-11 rounded-xl bg-[#29B864] hover:bg-[#229E55] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#044722] disabled:opacity-65"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Redefinindo senha...</span>
                </>
              ) : (
                <span>Redefinir sua nova senha</span>
              )}
            </button>

            <div className="mt-6 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setStep(RecoveryStep.CODE);
                }}
                className="text-sm font-semibold text-neutral-900 underline underline-offset-4 hover:text-[#084724] transition-colors whitespace-nowrap"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => onBackToLogin()}
                className="text-xs font-medium text-[#084724] hover:text-[#04361A] transition-colors whitespace-nowrap"
              >
                Voltar para o login
              </button>
            </div>
          </form>
        )}

        {step === RecoveryStep.SUCCESS && (
          <div className="text-center py-2">
            <div className="mx-auto my-6 w-16 h-16 rounded-full border-[3px] border-[#044722] flex items-center justify-center text-[#044722]">
              <Check className="w-8 h-8 stroke-[2.8]" aria-hidden="true" />
            </div>

            <h1 className="text-xl sm:text-[22px] font-bold text-neutral-950 tracking-tight text-balance">
              Senha redefinida com sucesso!
            </h1>
            <p className="mt-2 text-sm text-neutral-700 leading-relaxed max-w-[300px] mx-auto">
              Agora você já pode acessar a sua conta com a nova senha.
            </p>

            <div className="mt-8">
              <button
                type="button"
                onClick={() =>
                  onBackToLogin(
                    email.trim().toLowerCase(),
                    'Sua senha foi atualizada com sucesso. Realize o login abaixo.'
                  )
                }
                className="text-sm font-semibold text-[#084724] underline underline-offset-4 hover:text-[#04361A] transition-colors whitespace-nowrap"
              >
                Voltar para o login
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
