
import React, { useState } from 'react';
import {
  AlertCircleIcon,
  CheckCircleIcon,
  EditIcon,
  EyeIcon,
  EyeOffIcon,
  IdCardIcon,
  InfoIcon,
  LockIcon,
  MailIcon,
  ShieldIcon,
  SpinnerIcon,
  UserIcon,
} from '../NativeIcons';
import { AccessProfile, UserAccount } from '../../types/auth';
import { ApiError, usersApi } from '../../api';
import { OrganizerAvatar } from './EventCoverArt';

interface OrganizerProfileViewProps {
  user: UserAccount;
  onUserUpdated: (updatedUser: UserAccount) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const OrganizerProfileView: React.FC<OrganizerProfileViewProps> = ({
  user,
  onUserUpdated,
  onNotify,
}) => {
  const isAdmin = user.perfil === AccessProfile.ADMINISTRADOR;
  const isOrganizer = user.perfil === AccessProfile.ORGANIZADOR || isAdmin;
  const canEditInstitutionalData = user.perfil === AccessProfile.ORGANIZADOR;

  const [isEditingTopProfile, setIsEditingTopProfile] = useState<boolean>(false);
  const [isEditingBioOnly, setIsEditingBioOnly] = useState<boolean>(false);

  const [nome, setNome] = useState<string>(user.nome);
  const [siape, setSiape] = useState<string>(user.siape || '');
  const [institutionalEmail, setInstitutionalEmail] = useState<string>(
    user.institucionalEmail || ''
  );
  const [areaAtuacao, setAreaAtuacao] = useState<string>(user.areaAtuacao || '');
  const [infoInstitucional, setInfoInstitucional] = useState<string>(
    user.cargoDescricao || ''
  );
  const [biografia, setBiografia] = useState<string>(user.biografia || '');
  const [topFormError, setTopFormError] = useState<string | null>(null);
  const [bioError, setBioError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const MAX_BIO = 300;

  const handleSaveBioOnly = async () => {
    setSaving(true);
    setBioError(null);
    try {
      const updated = await usersApi.patchMyProfile({
        biography: biografia.trim().slice(0, MAX_BIO),
      });
      onUserUpdated(updated);
      setIsEditingBioOnly(false);
      onNotify('Biografia atualizada com sucesso.', 'success');
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Não foi possível salvar a biografia.';
      setBioError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTopProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nome.trim().length < 3) {
      setTopFormError('Informe seu nome completo (mínimo 3 caracteres).');
      return;
    }

    setTopFormError(null);
    setSaving(true);
    try {
      const updated = await usersApi.patchMyProfile({
        full_name: nome.trim(),
        biography: biografia.trim().slice(0, MAX_BIO),
        field_of_work: areaAtuacao.trim(),
        institutional_info: infoInstitucional.trim(),
        ...(canEditInstitutionalData
          ? {
              siape: siape.trim() || null,
              institutional_email: institutionalEmail.trim().toLowerCase(),
            }
          : {}),
      });
      onUserUpdated(updated);
      setIsEditingTopProfile(false);
      onNotify('Perfil atualizado com sucesso.', 'success');
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Não foi possível atualizar o perfil.';
      setTopFormError(msg);
    } finally {
      setSaving(false);
    }
  };

  const currentBioText =
    user.biografia ||
    (isAdmin
      ? 'Administrador geral e organizador de eventos científicos no IFCE Campus Cedro.'
      : isOrganizer
        ? 'Docente e coordenador(a) de projetos acadêmicos no IFCE Campus Cedro.'
        : 'Participante dos eventos científicos e atividades acadêmicas do IFCE Campus Cedro.');

  return (
    <div className="max-w-5xl space-y-5 pb-8">
      <div>
        <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
          Meu perfil
        </h1>
        <p className="mt-0.5 text-sm text-neutral-700">
          Visualize e mantenha seus dados sempre atualizados.
        </p>
      </div>

      <section className="rounded-2xl bg-[#F7F8F7] border border-neutral-200/90 shadow-sm p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="relative w-28 h-28 shrink-0">
            <OrganizerAvatar
              name={user.nome}
              photoUrl={user.fotoUrl}
              size="lg"
              className="w-28 h-28 border-2 border-white shadow-sm"
            />
          </div>

          <div className="flex-1 min-w-0">
            {isEditingTopProfile ? (
              <form onSubmit={handleSaveTopProfile} className="space-y-3">
                {topFormError && (
                  <p className="text-xs text-[#9E0B0F] flex items-center gap-1.5">
                    <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" />
                    {topFormError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
                  <div>
                    <label className="block text-xs font-bold text-[#08542A] mb-1">
                      Nome completo
                    </label>
                    <input
                      type="text"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#08542A] mb-1">
                      Área de atuação
                    </label>
                    <input
                      type="text"
                      value={areaAtuacao}
                      onChange={(e) => setAreaAtuacao(e.target.value)}
                      placeholder="Ex.: Ciência da Computação"
                      className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
                    />
                  </div>
                </div>

                <div className="max-w-2xl">
                  <label className="block text-xs font-bold text-[#08542A] mb-1">
                    Informações institucionais
                  </label>
                  <input
                    type="text"
                    value={infoInstitucional}
                    onChange={(e) => setInfoInstitucional(e.target.value)}
                    placeholder="Ex.: Docente EBTT / Campus Cedro"
                    className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
                  />
                </div>

                {canEditInstitutionalData && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl">
                    <div>
                      <label className="block text-xs font-bold text-[#08542A] mb-1">
                        SIAPE
                      </label>
                      <input
                        type="text"
                        value={siape}
                        onChange={(e) => setSiape(e.target.value)}
                        placeholder="Informe seu SIAPE"
                        className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#08542A] mb-1">
                        E-mail institucional
                      </label>
                      <input
                        type="email"
                        value={institutionalEmail}
                        onChange={(e) => setInstitutionalEmail(e.target.value)}
                        placeholder="seu.email@ifce.edu.br"
                        className="w-full h-9 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between max-w-2xl text-xs font-bold text-[#08542A] mb-1">
                    <label htmlFor="top-bio-input">Mini biografia</label>
                    <span className="tabular-nums font-medium">
                      {biografia.length}/{MAX_BIO}
                    </span>
                  </div>
                  <textarea
                    id="top-bio-input"
                    rows={3}
                    maxLength={MAX_BIO}
                    value={biografia}
                    onChange={(e) => setBiografia(e.target.value)}
                    className="w-full max-w-2xl rounded-xl border border-[#0E6935]/60 bg-white p-3 text-xs sm:text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
                    placeholder="Fale brevemente sobre seus interesses acadêmicos..."
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-65 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    {saving && <SpinnerIcon className="w-3.5 h-3.5" />}
                    <span>Salvar perfil</span>
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setNome(user.nome);
                      setSiape(user.siape || '');
                      setInstitutionalEmail(user.institucionalEmail || '');
                      setAreaAtuacao(user.areaAtuacao || '');
                      setInfoInstitucional(user.cargoDescricao || '');
                      setBiografia(user.biografia || '');
                      setTopFormError(null);
                      setIsEditingTopProfile(false);
                    }}
                    className="h-9 px-4 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] text-white text-xs font-semibold transition-colors"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-2xl font-bold text-[#08542A]">{user.nome}</h2>
                    {isOrganizer && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#044C23] text-[11px] font-bold tracking-wider text-white">
                        <ShieldIcon className="w-3.5 h-3.5" />
                        {isAdmin ? 'ADMINISTRADOR' : 'ORGANIZADOR'}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setNome(user.nome);
                      setSiape(user.siape || '');
                      setInstitutionalEmail(user.institucionalEmail || '');
                      setAreaAtuacao(user.areaAtuacao || '');
                      setInfoInstitucional(user.cargoDescricao || '');
                      setBiografia(user.biografia || '');
                      setTopFormError(null);
                      setIsEditingTopProfile(true);
                    }}
                    className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                  >
                    <EditIcon className="w-3.5 h-3.5" />
                    <span>Editar perfil</span>
                  </button>
                </div>

                {user.areaAtuacao && (
                  <p className="mt-1 text-xs font-semibold text-[#08542A]">
                    Área de atuação: {user.areaAtuacao}
                  </p>
                )}

                {user.cargoDescricao && (
                  <p className="mt-0.5 text-xs text-neutral-600">{user.cargoDescricao}</p>
                )}

                {!isOrganizer && user.solicitacaoOrganizadorPendente && (
                  <p className="mt-1.5 text-xs font-medium text-[#08542A]">
                    Solicitação para atuar como Organizador em análise pelo administrador.
                  </p>
                )}

                <p className="mt-2.5 text-sm text-[#08542A]/90 leading-relaxed max-w-3xl">
                  {currentBioText}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <div className={`grid grid-cols-1 ${isOrganizer ? 'md:grid-cols-2' : ''} gap-5`}>
        {isOrganizer && (
          <section className="rounded-2xl bg-white border border-[#0E6935]/55 p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 text-[#08542A]">
                <div className="flex items-center gap-2">
                  <LockIcon className="w-4 h-4" />
                  <h3 className="text-base font-bold">Vínculo institucional</h3>
                </div>
                <span className="text-[11px] font-medium text-neutral-500">
                  {canEditInstitutionalData
                    ? 'Editável no formulário acima'
                    : 'Somente leitura'}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-xl bg-[#F3F4F3] p-3.5 flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-full bg-white border border-neutral-200 flex items-center justify-center shrink-0">
                    <IdCardIcon className="w-4 h-4 text-[#08542A]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#08542A]">SIAPE</p>
                    <p className="text-sm text-[#08542A]/90 tabular-nums">
                      {user.siape || 'Não informado'}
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
                      {user.institucionalEmail || 'Não informado'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        <section className="rounded-2xl bg-white border border-[#0E6935]/55 p-5 flex flex-col justify-between">
          <div className="flex-1 flex flex-col">
            <div className="flex items-center gap-2 text-[#08542A]">
              <UserIcon className="w-4 h-4" />
              <h3 className="text-base font-bold">Sobre você</h3>
            </div>

            <div className="mt-3 flex items-center justify-between text-xs text-[#08542A]">
              <span className="font-medium">Sua mini bio</span>
              <span className="tabular-nums font-medium">
                {(isEditingBioOnly ? biografia : currentBioText).length}/{MAX_BIO}
              </span>
            </div>

            {bioError && (
              <p className="mt-2 text-xs text-[#9E0B0F] flex items-center gap-1.5">
                <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" />
                {bioError}
              </p>
            )}

            {isEditingBioOnly ? (
              <div className="mt-2 flex-1 flex flex-col gap-2.5">
                <textarea
                  rows={4}
                  maxLength={MAX_BIO}
                  value={biografia}
                  onChange={(e) => setBiografia(e.target.value)}
                  className="w-full flex-1 rounded-xl border border-[#0E6935] bg-white p-3 text-xs sm:text-sm text-neutral-900 focus:outline-none"
                  placeholder="Descreva brevemente sua atuação acadêmica e científica..."
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setBiografia(user.biografia || '');
                      setBioError(null);
                      setIsEditingBioOnly(false);
                    }}
                    className="h-8 px-3.5 rounded-xl bg-[#9E0B0F] text-white text-xs font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveBioOnly}
                    className="h-8 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-65 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {saving && <SpinnerIcon className="w-3.5 h-3.5" />}
                    <span>Salvar bio</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-2 flex-1 rounded-xl border border-neutral-400 bg-white p-3.5 min-h-[118px]">
                <p className="text-xs sm:text-sm text-neutral-800 leading-relaxed">
                  {currentBioText}
                </p>
              </div>
            )}
          </div>

          {!isEditingBioOnly && (
            <div className="flex justify-end pt-3">
              <button
                type="button"
                onClick={() => {
                  setBiografia(user.biografia || '');
                  setBioError(null);
                  setIsEditingBioOnly(true);
                }}
                aria-label="Editar mini biografia"
                title="Editar mini biografia"
                className="p-1.5 rounded-lg text-[#29B864] hover:bg-[#ECFDF3] transition-colors"
              >
                <EditIcon className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

interface OrganizerSettingsViewProps {
  user: UserAccount;
  onUserUpdated: (updatedUser: UserAccount) => void;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export const OrganizerSettingsView: React.FC<OrganizerSettingsViewProps> = ({
  user,
  onUserUpdated,
  onNotify,
}) => {
  const [emailStep, setEmailStep] = useState<'idle' | 'request' | 'confirm'>('idle');
  const [newEmail, setNewEmail] = useState<string>('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState<string>('');
  const [emailConfirmCode, setEmailConfirmCode] = useState<string>('');
  const [emailInfo, setEmailInfo] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [savingEmail, setSavingEmail] = useState<boolean>(false);

  const [editingPassword, setEditingPassword] = useState<boolean>(false);
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPasswords, setShowPasswords] = useState<boolean>(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState<boolean>(false);

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setEmailError('Informe um endereço de e-mail válido.');
      return;
    }
    if (!emailCurrentPassword) {
      setEmailError('Informe sua senha atual para confirmar a solicitação.');
      return;
    }

    setEmailError(null);
    setSavingEmail(true);
    try {
      const resp = await usersApi.requestEmailChange(cleaned, emailCurrentPassword);
      setEmailStep('confirm');
      setEmailCurrentPassword('');
      setEmailConfirmCode('');
      setEmailInfo(
        resp.message ||
          `Enviamos um código de confirmação para ${cleaned}. Informe-o abaixo para concluir a alteração.`
      );
      onNotify('Código de confirmação enviado para o novo e-mail.', 'info');
    } catch (err) {
      setEmailError(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível iniciar a alteração de e-mail.'
      );
    } finally {
      setSavingEmail(false);
    }
  };

  const handleConfirmEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailConfirmCode.trim()) {
      setEmailError('Informe o código de confirmação recebido no novo e-mail.');
      return;
    }

    setEmailError(null);
    setSavingEmail(true);
    try {
      const updatedUser = await usersApi.confirmEmailChange(emailConfirmCode.trim());
      onUserUpdated(updatedUser);
      setEmailStep('idle');
      setEmailInfo(null);
      setNewEmail('');
      setEmailConfirmCode('');
      onNotify('E-mail principal atualizado com sucesso.', 'success');
    } catch (err) {
      setEmailError(
        err instanceof ApiError
          ? err.message
          : 'Código inválido ou expirado para alteração de e-mail.'
      );
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      setPasswordError('Informe a sua senha atual.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('A confirmação da nova senha não confere.');
      return;
    }

    setPasswordError(null);
    setSavingPassword(true);
    try {
      await usersApi.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setEditingPassword(false);
      onNotify('Senha alterada com sucesso.', 'success');
    } catch (err) {
      setPasswordError(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível atualizar a senha.'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-5 pb-8">
      <div>
        <h1 className="text-2xl sm:text-[26px] font-bold text-[#08542A] tracking-tight">
          Configurações
        </h1>
        <p className="mt-0.5 text-sm text-neutral-700">
          Gerencie suas informações de acesso e preferências na plataforma.
        </p>
      </div>

      {/* Card E-mail (fluxo em 2 etapas na API) */}
      <section className="rounded-2xl bg-[#F7F8F7] border border-neutral-200/90 shadow-sm p-5 sm:p-6">
        <h2 className="text-base font-bold text-[#08542A]">E-mail</h2>
        <p className="mt-1 text-sm text-neutral-800">{user.email}</p>

        {emailStep === 'idle' && (
          <button
            type="button"
            onClick={() => {
              setNewEmail('');
              setEmailCurrentPassword('');
              setEmailError(null);
              setEmailInfo(null);
              setEmailStep('request');
            }}
            className="mt-3.5 h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 shadow-xs"
          >
            <EditIcon className="w-3.5 h-3.5" />
            <span>Alterar e-mail</span>
          </button>
        )}

        {emailStep === 'request' && (
          <form onSubmit={handleRequestEmailChange} className="mt-4 max-w-md space-y-3">
            {emailError && (
              <p className="text-xs text-[#9E0B0F] flex items-center gap-1.5">
                <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" />
                {emailError}
              </p>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#08542A] mb-1">
                Novo e-mail
              </label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="novo.email@ifce.edu.br"
                className="w-full h-10 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#08542A] mb-1">
                Senha atual
              </label>
              <input
                type="password"
                value={emailCurrentPassword}
                onChange={(e) => setEmailCurrentPassword(e.target.value)}
                placeholder="Confirme com sua senha atual"
                className="w-full h-10 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={savingEmail}
                className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-65 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {savingEmail && <SpinnerIcon className="w-3.5 h-3.5" />}
                <span>Enviar código de confirmação</span>
              </button>
              <button
                type="button"
                disabled={savingEmail}
                onClick={() => setEmailStep('idle')}
                className="h-9 px-4 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] text-white text-xs font-semibold"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {emailStep === 'confirm' && (
          <form onSubmit={handleConfirmEmailChange} className="mt-4 max-w-md space-y-3">
            {emailInfo && (
              <p className="text-xs text-[#044722] bg-[#ECFDF3] border border-[#29B864]/35 rounded-lg p-2.5 flex items-start gap-2">
                <CheckCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-[#0B6B35]" />
                <span>{emailInfo}</span>
              </p>
            )}
            {emailError && (
              <p className="text-xs text-[#9E0B0F] flex items-center gap-1.5">
                <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" />
                {emailError}
              </p>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#08542A] mb-1">
                Código de confirmação
              </label>
              <input
                type="text"
                value={emailConfirmCode}
                onChange={(e) => setEmailConfirmCode(e.target.value)}
                placeholder="Digite o código enviado ao novo e-mail"
                className="w-full h-10 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm font-mono text-neutral-900 focus:outline-none focus:border-[#08542A]"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={savingEmail}
                className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-65 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {savingEmail && <SpinnerIcon className="w-3.5 h-3.5" />}
                <span>Confirmar novo e-mail</span>
              </button>
              <button
                type="button"
                disabled={savingEmail}
                onClick={() => {
                  setEmailStep('idle');
                  setEmailInfo(null);
                  setEmailError(null);
                }}
                className="h-9 px-4 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] text-white text-xs font-semibold"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Card Senha */}
      <section className="rounded-2xl bg-[#F7F8F7] border border-neutral-200/90 shadow-sm p-5 sm:p-6">
        <h2 className="text-base font-bold text-[#08542A]">Senha</h2>
        <p className="mt-1 text-sm text-neutral-800 tracking-widest select-none">
          ••••••••••••
        </p>

        {!editingPassword ? (
          <button
            type="button"
            onClick={() => {
              setPasswordError(null);
              setEditingPassword(true);
            }}
            className="mt-3.5 h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 shadow-xs"
          >
            <EditIcon className="w-3.5 h-3.5" />
            <span>Alterar senha</span>
          </button>
        ) : (
          <form onSubmit={handleSavePassword} className="mt-4 max-w-md space-y-3">
            {passwordError && (
              <p className="text-xs text-[#9E0B0F] flex items-center gap-1.5">
                <AlertCircleIcon className="w-3.5 h-3.5 shrink-0" />
                {passwordError}
              </p>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#08542A] mb-1">
                Senha atual
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#08542A] mb-1">
                Nova senha (mínimo 6 caracteres)
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#08542A] mb-1">
                Confirmar nova senha
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#0E6935]/60 bg-white text-sm text-neutral-900 focus:outline-none focus:border-[#08542A]"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              className="text-xs font-medium text-neutral-700 hover:text-[#08542A] inline-flex items-center gap-1.5"
            >
              {showPasswords ? (
                <EyeOffIcon className="w-3.5 h-3.5" />
              ) : (
                <EyeIcon className="w-3.5 h-3.5" />
              )}
              <span>{showPasswords ? 'Ocultar senhas' : 'Mostrar senhas'}</span>
            </button>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={savingPassword}
                className="h-9 px-4 rounded-xl bg-[#29B864] hover:bg-[#219A53] disabled:opacity-65 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {savingPassword && <SpinnerIcon className="w-3.5 h-3.5" />}
                <span>Atualizar senha</span>
              </button>
              <button
                type="button"
                disabled={savingPassword}
                onClick={() => setEditingPassword(false)}
                className="h-9 px-4 rounded-xl bg-[#9E0B0F] hover:bg-[#7F080B] text-white text-xs font-semibold"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Card informativo de desativação de conta (sem auto-exclusão na API) */}
      <section className="rounded-2xl bg-[#F7F8F7] border border-neutral-200/90 shadow-sm p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <InfoIcon className="w-5 h-5 text-[#08542A] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold text-[#08542A]">
              Desativação e preservação da conta
            </h2>
            <p className="mt-1 text-sm text-neutral-700 leading-relaxed">
              Para preservar a integridade dos certificados emitidos, listas de presença e
              histórico de eventos da instituição, a inativação de contas é realizada
              exclusivamente pela administração do IFCE Campus Cedro.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
