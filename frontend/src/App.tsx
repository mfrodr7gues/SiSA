
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import {
  AccessProfile,
  AuthView,
  RecoveryStep,
  RegisterStep,
  UserAccount,
} from './types/auth';
import { AdminView, OrganizerView } from './types/events';
import {
  authApi,
  cleanupLegacyMockStorage,
  clearAuthTokens,
  getRefreshToken,
  refreshAccessToken,
  subscribeUnauthorized,
  usersApi,
} from './api';
import { LoginScreen } from './components/auth/LoginScreen';
import { PasswordRecoveryScreen } from './components/auth/PasswordRecoveryScreen';
import { RegisterScreen } from './components/auth/RegisterScreen';
import { OrganizerPortal } from './components/organizer/OrganizerPortal';
import { AdminPortal } from './components/admin/AdminPortal';
import { ConfirmModal } from './components/organizer/ConfirmModal';
import { SpinnerIcon as Loader2 } from './components/NativeIcons';
import { SisaWordmark } from './components/SisaLogo';

export default function App() {
  const [authenticatedUser, setAuthenticatedUser] = useState<UserAccount | null>(null);
  const [currentView, setCurrentView] = useState<AuthView>(AuthView.LOGIN);
  const [isBootstrappingSession, setIsBootstrappingSession] = useState<boolean>(() =>
    Boolean(getRefreshToken())
  );

  const [prefillLoginIdentifier, setPrefillLoginIdentifier] = useState<string>('');
  const [prefillLoginProfile, setPrefillLoginProfile] = useState<AccessProfile>(
    AccessProfile.PARTICIPANTE
  );
  const [recoveryPrefillEmail, setRecoveryPrefillEmail] = useState<string>('');
  const [viewKey, setViewKey] = useState<number>(0);
  const [loginBannerFeedback, setLoginBannerFeedback] = useState<string | null>(null);
  const [portalKey, setPortalKey] = useState<number>(0);

  // Controla a confirmação antes de encerrar a sessão.
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState<boolean>(false);

  useEffect(() => {
    cleanupLegacyMockStorage();

    const controller = new AbortController();
    const restoreSession = async () => {
      const refresh = getRefreshToken();
      if (!refresh) {
        setIsBootstrappingSession(false);
        return;
      }

      try {
        const access = await refreshAccessToken();
        if (!access || controller.signal.aborted) {
          clearAuthTokens();
          setIsBootstrappingSession(false);
          return;
        }
        const profile = await usersApi.getMyProfile(controller.signal);
        if (!controller.signal.aborted) {
          setAuthenticatedUser(profile);
          setCurrentView(AuthView.AUTHENTICATED);
        }
      } catch {
        if (!controller.signal.aborted) {
          clearAuthTokens();
          setAuthenticatedUser(null);
          setCurrentView(AuthView.LOGIN);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsBootstrappingSession(false);
        }
      }
    };

    void restoreSession();

    const unsubscribe = subscribeUnauthorized(() => {
      setAuthenticatedUser(null);
      setLoginBannerFeedback('Sua sessão expirou. Faça login novamente para continuar.');
      setCurrentView(AuthView.LOGIN);
      setViewKey((k) => k + 1);
    });

    return () => {
      controller.abort();
      unsubscribe();
    };
  }, []);

  const handleLoginSuccess = useCallback((user: UserAccount) => {
    setAuthenticatedUser(user);
    setLoginBannerFeedback(null);
    setPortalKey((k) => k + 1);
    setCurrentView(AuthView.AUTHENTICATED);
  }, []);

  const handleUpdateAuthenticatedUser = useCallback((updatedUser: UserAccount) => {
    setAuthenticatedUser(updatedUser);
  }, []);

  const handleRefreshAuthenticatedProfile = useCallback(async () => {
    try {
      const profile = await usersApi.getMyProfile();
      setAuthenticatedUser(profile);
    } catch {
      // Erros de autorização são tratados pelo interceptor global
    }
  }, []);

  // Executa o encerramento da sessão.
  const handleLogout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      clearAuthTokens();
    } finally {
      setAuthenticatedUser(null);
      setPrefillLoginIdentifier('');
      setLoginBannerFeedback('Sessão encerrada com segurança.');
      setCurrentView(AuthView.LOGIN);
      setViewKey((k) => k + 1);
    }
  }, []);

  // Abre a confirmação quando o usuário clica em Sair.
  const requestLogout = useCallback(() => {
    setLogoutConfirmOpen(true);
  }, []);

  // Só encerra a sessão depois da confirmação.
  const confirmLogout = useCallback(() => {
    setLogoutConfirmOpen(false);
    void handleLogout();
  }, [handleLogout]);

  if (isBootstrappingSession) {
    return (
      <div className="min-h-screen w-full bg-[#F5F5F5] flex flex-col items-center justify-center gap-4 px-4">
        <SisaWordmark height={44} />
        <div className="flex items-center gap-2.5 text-sm font-medium text-[#044722]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Restaurando sessão...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen w-full">
      {currentView === AuthView.AUTHENTICATED &&
        authenticatedUser &&
        (authenticatedUser.perfil === AccessProfile.ADMINISTRADOR ? (
          <AdminPortal
            key={`admin-portal-${authenticatedUser.id}-${portalKey}`}
            user={authenticatedUser}
            initialView={AdminView.INICIO}
            onUpdateAuthenticatedUser={handleUpdateAuthenticatedUser}
            onRefreshAuthenticatedProfile={handleRefreshAuthenticatedProfile}
            onLogout={requestLogout}
          />
        ) : (
          <OrganizerPortal
            key={`portal-${authenticatedUser.perfil}-${authenticatedUser.id}-${portalKey}`}
            user={authenticatedUser}
            initialView={OrganizerView.INICIO}
            onUpdateUser={handleUpdateAuthenticatedUser}
            onLogout={requestLogout}
          />
        ))}

      {currentView === AuthView.RECOVERY && (
        <PasswordRecoveryScreen
          key={`recovery-${viewKey}`}
          initialEmail={recoveryPrefillEmail}
          initialStep={RecoveryStep.EMAIL}
          onBackToLogin={(resetEmail, successMessage) => {
            if (resetEmail) {
              setPrefillLoginProfile(AccessProfile.PARTICIPANTE);
              setPrefillLoginIdentifier(resetEmail);
            }
            if (successMessage) {
              setLoginBannerFeedback(successMessage);
            }
            setCurrentView(AuthView.LOGIN);
            setViewKey((k) => k + 1);
          }}
        />
      )}

      {currentView === AuthView.REGISTER && (
        <RegisterScreen
          key={`register-${viewKey}`}
          initialStep={RegisterStep.ACCOUNT_DATA}
          onBackToLogin={(registeredEmail, feedback) => {
            if (registeredEmail) {
              setPrefillLoginProfile(AccessProfile.PARTICIPANTE);
              setPrefillLoginIdentifier(registeredEmail);
            }
            if (feedback) {
              setLoginBannerFeedback(feedback);
            }
            setCurrentView(AuthView.LOGIN);
            setViewKey((k) => k + 1);
          }}
        />
      )}

      {currentView === AuthView.LOGIN && (
        <LoginScreen
          key={`login-${viewKey}-${prefillLoginProfile}-${prefillLoginIdentifier}`}
          initialIdentifier={prefillLoginIdentifier}
          initialProfile={prefillLoginProfile}
          bannerFeedback={loginBannerFeedback}
          onClearBanner={() => setLoginBannerFeedback(null)}
          onLoginSuccess={handleLoginSuccess}
          onNavigateRecovery={(email) => {
            setRecoveryPrefillEmail(email || '');
            setCurrentView(AuthView.RECOVERY);
            setViewKey((k) => k + 1);
          }}
          onNavigateRegister={() => {
            setLoginBannerFeedback(null);
            setCurrentView(AuthView.REGISTER);
            setViewKey((k) => k + 1);
          }}
        />
      )}

      {/* Confirmação de saída compartilhada entre todos os perfis. */}
      <ConfirmModal
        open={logoutConfirmOpen}
        title="Deseja realmente sair?"
        description="Sua sessão será encerrada e você retornará à tela de login."
        cancelLabel="Agora não"
        confirmLabel="Sair"
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={confirmLogout}
      />
    </div>
  );
}
