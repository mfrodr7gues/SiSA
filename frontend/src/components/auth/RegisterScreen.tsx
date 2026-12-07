
import React, { useState } from 'react';
import {
  UserIcon as User,
  MailIcon as Mail,
  LockIcon as Lock,
  EyeIcon as Eye,
  EyeOffIcon as EyeOff,
  StarIcon as Star,
  ShieldIcon as Shield,
  InfoIcon as Info,
  CheckIcon as Check,
  AlertCircleIcon as AlertCircle,
  SpinnerIcon as Loader2,
} from '../NativeIcons';
import { RegisterStep } from '../../types/auth';
import { ApiError, authApi } from '../../api';
import { AgoraEmblem, SisaWordmark } from '../SisaLogo';

interface RegisterScreenProps {
  initialStep?: RegisterStep;
  onBackToLogin: (registeredEmail?: string, feedback?: string) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SIAPE_REGEX = /^\d{6,10}$/;

export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  initialStep = RegisterStep.ACCOUNT_DATA,
  onBackToLogin,
}) => {
  const [step, setStep] = useState<RegisterStep>(initialStep);

  const [nome, setNome] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [senha, setSenha] = useState<string>('');
  const [confirmacaoSenha, setConfirmacaoSenha] = useState<string>('');
  const [showSenha, setShowSenha] = useState<boolean>(false);
  const [showConfirmacao, setShowConfirmacao] = useState<boolean>(false);

  const [isServidorIfce, setIsServidorIfce] = useState<boolean | null>(null);
  const [institucionalEmail, setInstitucionalEmail] = useState<string>('');
  const [siape, setSiape] = useState<string>('');

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleStep1Continue = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!nome.trim() || nome.trim().length < 3) {
      setErrorMessage('Informe o seu nome completo.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      setErrorMessage('Informe um endereço de e-mail válido.');
      return;
    }

    if (!senha || senha.length < 6) {
      setErrorMessage('A senha deve possuir no mínimo 6 caracteres.');
      return;
    }

    if (senha !== confirmacaoSenha) {
      setErrorMessage('A confirmação de senha não coincide com a senha digitada.');
      return;
    }

    setStep(RegisterStep.INSTITUTIONAL_BOND);
  };

  const finalizeRegistration = async (wantsOrganizer: boolean) => {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await authApi.register({
        full_name: nome.trim(),
        email: email.trim().toLowerCase(),
        password: senha,
        request_organizer: wantsOrganizer,
        siape: wantsOrganizer ? siape.trim() : undefined,
        institutional_email: wantsOrganizer
          ? institucionalEmail.trim().toLowerCase()
          : undefined,
      });

      setStep(RegisterStep.SUCCESS);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          'Não foi possível concluir o cadastro. Verifique os dados e tente novamente.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStep2Continue = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (isServidorIfce === null) {
      setErrorMessage('Selecione uma das opções de vínculo para prosseguir.');
      return;
    }

    if (isServidorIfce) {
      if (!institucionalEmail && email.toLowerCase().endsWith('ifce.edu.br')) {
        setInstitucionalEmail(email.trim().toLowerCase());
      }

      setStep(RegisterStep.ORGANIZER_REQUEST);
    } else {
      void finalizeRegistration(false);
    }
  };

  const handleStep3Submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanInstEmail = institucionalEmail.trim().toLowerCase();

    if (!cleanInstEmail || !EMAIL_REGEX.test(cleanInstEmail)) {
      setErrorMessage('Informe o seu e-mail institucional válido.');
      return;
    }

    if (!SIAPE_REGEX.test(siape.trim())) {
      setErrorMessage('Informe um número de SIAPE válido (somente dígitos numéricos).');
      return;
    }

    void finalizeRegistration(true);
  };

  if (step === RegisterStep.SUCCESS) {
    return (
      <div className="min-h-screen w-full bg-[#F5F5F5] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[460px] rounded-2xl bg-white shadow-[0_6px_28px_rgba(0,0,0,0.08)] px-6 py-9 sm:px-10 sm:py-11 text-center">
          <div className="flex justify-center">
            <SisaWordmark height={44} />
          </div>

          <div className="mx-auto my-6 w-16 h-16 rounded-full border-[3px] border-[#044722] flex items-center justify-center text-[#044722]">
            <Check className="w-8 h-8 stroke-[2.8]" aria-hidden="true" />
          </div>

          <h1 className="text-xl sm:text-[22px] font-bold text-[#044722] tracking-tight text-balance">
            Cadastro realizado com sucesso!
          </h1>

          <p className="mt-2.5 text-sm text-neutral-700 leading-relaxed max-w-[330px] mx-auto">
            Sua conta foi criada como participante.
            {isServidorIfce && (
              <>
                {' '}
                A solicitação para acesso como organizador está em análise pelo administrador.
              </>
            )}
          </p>

          <div className="mt-8">
            <button
              type="button"
              onClick={() =>
                onBackToLogin(
                  email.trim().toLowerCase(),
                  'Conta criada com sucesso! Realize o login utilizando seu e-mail e senha.'
                )
              }
              className="text-sm font-semibold text-[#084724] underline underline-offset-4 hover:text-[#04361A] transition-colors whitespace-nowrap"
            >
              Voltar para o login
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderStepper = () => {
    const items = [
      { id: RegisterStep.ACCOUNT_DATA, label: 'Dados da conta' },
      { id: RegisterStep.INSTITUTIONAL_BOND, label: 'Vínculo institucional' },
      { id: RegisterStep.ORGANIZER_REQUEST, label: 'Acesso como organizador' },
    ];

    return (
      <div className="flex items-start justify-between max-w-[340px] w-full mx-auto lg:mx-0">
        {items.map((item, idx) => {
          const isCompleted = step > item.id;
          const isActive = step === item.id;

          return (
            <React.Fragment key={item.id}>
              <div className="flex flex-col items-center text-center w-24">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold font-mono tabular-nums transition-colors ${
                    isCompleted || isActive
                      ? 'bg-[#044722] text-white'
                      : 'border border-[#044722] bg-white text-[#044722]'
                  }`}
                >
                  {isCompleted ? <Check className="w-4 h-4 stroke-[2.6]" /> : item.id}
                </div>

                <span className="mt-2 text-[11px] leading-tight font-medium text-neutral-800">
                  {item.label}
                </span>
              </div>

              {idx < items.length - 1 && (
                <div
                  className={`flex-1 h-px mt-4.5 -mx-2 ${
                    isCompleted ? 'bg-[#044722]' : 'bg-neutral-300'
                  }`}
                  aria-hidden="true"
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen w-full bg-white flex flex-col">
      <div className="w-full max-w-[1060px] mx-auto px-6 py-8 sm:px-10 sm:py-12 flex-1 flex flex-col justify-center">
        <header className="flex flex-col-reverse sm:flex-row sm:items-start sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-neutral-950 text-balance">
              {step === RegisterStep.ACCOUNT_DATA && 'Crie sua conta no SiSA!'}
              {step === RegisterStep.INSTITUTIONAL_BOND &&
                'Vamos confirmar algumas informações!'}
              {step === RegisterStep.ORGANIZER_REQUEST &&
                'Solicitação de acesso como organizador!'}
            </h1>

            <p className="mt-1 text-sm sm:text-[15px] text-neutral-700">
              {step === RegisterStep.ACCOUNT_DATA &&
                'Preencha os dados abaixo para começar.'}
              {step === RegisterStep.INSTITUTIONAL_BOND &&
                'A seguir, prosseguiremos com o cadastro.'}
              {step === RegisterStep.ORGANIZER_REQUEST &&
                'Preencha o que se pede para finalizar o cadastro.'}
            </p>
          </div>

          <SisaWordmark height={42} className="shrink-0" />
        </header>

        {errorMessage && (
          <div
            role="alert"
            className="mb-6 max-w-[520px] flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-3 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {step === RegisterStep.ACCOUNT_DATA && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-6">
              <form onSubmit={handleStep1Continue} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="reg-nome"
                    className="block text-sm font-semibold text-neutral-900 mb-1.5"
                  >
                    Nome completo <span className="text-[#084724]">*</span>
                  </label>

                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                      <User className="w-[18px] h-[18px]" />
                    </span>

                    <input
                      id="reg-nome"
                      type="text"
                      value={nome}
                      onChange={(e) => {
                        setNome(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Digite seu nome completo"
                      className="w-full h-11 pl-10 pr-4 text-sm rounded-xl border border-[#165B33]/75 bg-white text-neutral-900 placeholder:text-neutral-500 hover:border-[#044722] focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-email"
                    className="block text-sm font-semibold text-neutral-900 mb-1.5"
                  >
                    E-mail <span className="text-[#084724]">*</span>
                  </label>

                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                      <Mail className="w-[18px] h-[18px]" />
                    </span>

                    <input
                      id="reg-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Digite seu e-mail"
                      className="w-full h-11 pl-10 pr-4 text-sm rounded-xl border border-[#165B33]/75 bg-white text-neutral-900 placeholder:text-neutral-500 hover:border-[#044722] focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-senha"
                    className="block text-sm font-semibold text-neutral-900 mb-1.5"
                  >
                    Senha <span className="text-[#084724]">*</span>
                  </label>

                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                      <Lock className="w-[18px] h-[18px]" />
                    </span>

                    <input
                      id="reg-senha"
                      type={showSenha ? 'text' : 'password'}
                      value={senha}
                      onChange={(e) => {
                        setSenha(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Digite sua senha"
                      className="w-full h-11 pl-10 pr-11 text-sm rounded-xl border border-[#165B33]/75 bg-white text-neutral-900 placeholder:text-neutral-500 hover:border-[#044722] focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
                    />

                    <button
                      type="button"
                      onClick={() => setShowSenha((prev) => !prev)}
                      aria-label={showSenha ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#044722]/75 hover:text-[#044722]"
                    >
                      {showSenha ? (
                        <Eye className="w-[18px] h-[18px]" />
                      ) : (
                        <EyeOff className="w-[18px] h-[18px]" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-confirma"
                    className="block text-sm font-semibold text-neutral-900 mb-1.5"
                  >
                    Confirmação de senha <span className="text-[#084724]">*</span>
                  </label>

                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                      <Lock className="w-[18px] h-[18px]" />
                    </span>

                    <input
                      id="reg-confirma"
                      type={showConfirmacao ? 'text' : 'password'}
                      value={confirmacaoSenha}
                      onChange={(e) => {
                        setConfirmacaoSenha(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Digite sua senha novamente"
                      className="w-full h-11 pl-10 pr-11 text-sm rounded-xl border border-[#165B33]/75 bg-white text-neutral-900 placeholder:text-neutral-500 hover:border-[#044722] focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
                    />

                    <button
                      type="button"
                      onClick={() => setShowConfirmacao((prev) => !prev)}
                      aria-label={
                        showConfirmacao ? 'Ocultar confirmação' : 'Mostrar confirmação'
                      }
                      className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#044722]/75 hover:text-[#044722]"
                    >
                      {showConfirmacao ? (
                        <Eye className="w-[18px] h-[18px]" />
                      ) : (
                        <EyeOff className="w-[18px] h-[18px]" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="w-full h-11 rounded-xl bg-[#29B864] hover:bg-[#229E55] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Continuar
                  </button>
                </div>
              </form>

              <div className="my-5 flex items-center gap-3" aria-hidden="true">
                <div className="h-px flex-1 bg-neutral-300" />
                <span className="text-xs font-semibold text-neutral-700">Ou</span>
                <div className="h-px flex-1 bg-neutral-300" />
              </div>

              <p className="text-center text-xs text-neutral-700">
                Já possui uma conta?{' '}
                <button
                  type="button"
                  onClick={() => onBackToLogin()}
                  className="font-bold text-[#084724] hover:text-[#04361A] underline underline-offset-3"
                >
                  Entrar
                </button>
              </p>
            </div>

            <aside className="lg:col-span-6 flex flex-col items-center lg:items-start">
              {renderStepper()}

              <div className="mt-6 w-full max-w-[400px] rounded-2xl bg-[#E3F3EA] shadow-[0_6px_24px_rgba(4,71,34,0.10)] p-6 space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[#044722]">
                    <User className="w-4 h-4 text-[#044722]" />
                    <span>Dados da conta</span>
                  </div>

                  <p className="mt-1 text-xs leading-relaxed text-neutral-700">
                    Informe seus dados pessoais para criar sua conta no sistema. Eles serão
                    utilizados apenas para identificação e acesso à plataforma.
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[#044722]">
                    <Star className="w-4 h-4 text-[#044722]" />
                    <span>Vínculo institucional</span>
                  </div>

                  <p className="mt-1 text-xs leading-relaxed text-neutral-700">
                    Na próxima etapa, será necessário confirmar se você é servidor do IFCE. Caso
                    seja, informe seu e-mail institucional e SIAPE.
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[#044722]">
                    <Shield className="w-4 h-4 text-[#044722]" />
                    <span>Acesso como organizador</span>
                  </div>

                  <p className="mt-1 text-xs leading-relaxed text-neutral-700">
                    Se for servidor, você poderá solicitar acesso como organizador para criar e
                    gerenciar eventos. A solicitação será analisada pelo administrador do sistema.
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs font-medium text-[#084724]">* Campo obrigatório</p>
            </aside>
          </div>
        )}

        {step === RegisterStep.INSTITUTIONAL_BOND && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-7 space-y-6">
              {renderStepper()}

              <form onSubmit={handleStep2Continue} className="space-y-4 max-w-[490px]">
                <div className="rounded-2xl bg-[#E3F3EA] shadow-[0_6px_24px_rgba(4,71,34,0.10)] p-5 flex items-center gap-4">
                  <AgoraEmblem size={58} className="shrink-0" />

                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-[#044722]">
                      Você é servidor do IFCE?
                    </h2>

                    <p className="mt-1 text-xs sm:text-sm text-neutral-700 leading-relaxed">
                      Se sim, você poderá solicitar acesso como organizador após o cadastro.
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#165B33]/80 bg-white p-4 space-y-2.5">
                  <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-[#ECFDF3]/50 cursor-pointer">
                    <input
                      type="radio"
                      name="servidor-ifce"
                      checked={isServidorIfce === true}
                      onChange={() => {
                        setIsServidorIfce(true);
                        setErrorMessage(null);
                      }}
                      className="w-4 h-4 accent-[#044722]"
                    />

                    <span className="text-sm font-medium text-neutral-900">
                      Sim, sou servidor do IFCE Campus Cedro.
                    </span>
                  </label>

                  <label className="flex items-center gap-3 p-2 rounded-lg hover:bg-[#ECFDF3]/50 cursor-pointer">
                    <input
                      type="radio"
                      name="servidor-ifce"
                      checked={isServidorIfce === false}
                      onChange={() => {
                        setIsServidorIfce(false);
                        setErrorMessage(null);
                      }}
                      className="w-4 h-4 accent-[#044722]"
                    />

                    <span className="text-sm font-medium text-neutral-900">
                      Não, gostaria de ser apenas participante.
                    </span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 rounded-xl bg-[#29B864] hover:bg-[#229E55] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-65"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Concluindo cadastro...</span>
                    </>
                  ) : isServidorIfce === false ? (
                    <span>Cadastrar</span>
                  ) : (
                    <span>Continuar</span>
                  )}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setStep(RegisterStep.ACCOUNT_DATA);
                    }}
                    className="text-sm font-semibold text-[#084724] underline underline-offset-4 hover:text-[#04361A]"
                  >
                    Voltar
                  </button>
                </div>
              </form>
            </div>

            <aside className="lg:col-span-5 lg:border-l lg:border-[#044722]/45 lg:pl-8 py-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#044722]">
                <Info className="w-4 h-4 text-[#044722]" />
                <span>Sobre essa etapa</span>
              </div>

              <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-neutral-700">
                Nesta etapa, precisamos saber se você é servidor do IFCE para liberar acesso como
                organizador. Caso não seja, você seguirá como participante.
              </p>
            </aside>
          </div>
        )}

        {step === RegisterStep.ORGANIZER_REQUEST && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-7 space-y-6">
              {renderStepper()}

              <form onSubmit={handleStep3Submit} noValidate className="space-y-4 max-w-[460px]">
                <div>
                  <label
                    htmlFor="reg-inst-email"
                    className="block text-sm font-semibold text-neutral-900 mb-1.5"
                  >
                    E-mail institucional <span className="text-[#084724]">*</span>
                  </label>

                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                      <Mail className="w-[18px] h-[18px]" />
                    </span>

                    <input
                      id="reg-inst-email"
                      type="email"
                      value={institucionalEmail}
                      onChange={(e) => {
                        setInstitucionalEmail(e.target.value);
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Digite seu e-mail institucional"
                      className="w-full h-11 pl-10 pr-4 text-sm rounded-xl border border-[#165B33]/75 bg-white text-neutral-900 placeholder:text-neutral-500 hover:border-[#044722] focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-siape"
                    className="block text-sm font-semibold text-neutral-900 mb-1.5"
                  >
                    SIAPE <span className="text-[#084724]">*</span>
                  </label>

                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#044722]/75">
                      <User className="w-[18px] h-[18px]" />
                    </span>

                    <input
                      id="reg-siape"
                      type="text"
                      inputMode="numeric"
                      value={siape}
                      onChange={(e) => {
                        setSiape(e.target.value.replace(/\D/g, '').slice(0, 10));
                        if (errorMessage) setErrorMessage(null);
                      }}
                      placeholder="Digite seu SIAPE"
                      className="w-full h-11 pl-10 pr-4 text-sm font-mono tabular-nums rounded-xl border border-[#165B33]/75 bg-white text-neutral-900 placeholder:font-sans placeholder:text-neutral-500 hover:border-[#044722] focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-11 rounded-xl bg-[#29B864] hover:bg-[#229E55] text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-65"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Enviando solicitação...</span>
                      </>
                    ) : (
                      <span>Solicitar acesso</span>
                    )}
                  </button>
                </div>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setStep(RegisterStep.INSTITUTIONAL_BOND);
                    }}
                    className="text-sm font-semibold text-[#084724] underline underline-offset-4 hover:text-[#04361A]"
                  >
                    Voltar
                  </button>
                </div>
              </form>
            </div>

            <aside className="lg:col-span-5 lg:border-l lg:border-[#044722]/45 lg:pl-8 py-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#044722]">
                <Info className="w-4 h-4 text-[#044722]" />
                <span>Sobre essa etapa</span>
              </div>

              <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-neutral-700">
                Informe seu e-mail institucional e SIAPE para validarmos seu vínculo e
                prosseguirmos com a solicitação de acesso como organizador.
              </p>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
