import React, { useState } from 'react';
import {
  AlertCircleIcon as AlertCircle,
  AwardIcon as Award,
  CheckCircleIcon as CheckCircle2,
  CloseIcon as X,
  SearchIcon as Search,
  SpinnerIcon as Loader2,
} from './NativeIcons';
import { certificatesApi, ApiError } from '../api';
import {
  formatDateBR,
  formatDateTimeBR,
  formatWorkloadFromMinutes,
} from '../api/mappers';
import { CertificateValidationResult } from '../types/events';

interface CertificateValidationModalProps {
  initialCode?: string;
  onClose: () => void;
}

export const CertificateValidationModal: React.FC<CertificateValidationModalProps> = ({
  initialCode = '',
  onClose,
}) => {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CertificateValidationResult | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setError('Informe o identificador ou código de validação do certificado.');
      setResult(null);
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const data = await certificatesApi.validateCertificatePublic(trimmed);
      setResult(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 404
            ? 'Certificado não encontrado ou inválido para o código informado.'
            : err.message
        );
      } else {
        setError('Não foi possível validar o certificado neste momento.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="validate-cert-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-neutral-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-200 bg-[#F9FBFA]">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-[#E6F4EC] text-[#044722] flex items-center justify-center">
              <Award className="w-4 h-4" />
            </span>
            <div>
              <h2 id="validate-cert-title" className="text-base font-bold text-neutral-950">
                Validar Certificado SiSA
              </h2>
              <p className="text-xs text-neutral-600">
                Consulta pública de autenticidade de certificados emitidos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de validação"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <form onSubmit={handleVerify} className="space-y-3">
            <label
              htmlFor="cert-validation-code"
              className="block text-xs font-semibold text-neutral-800"
            >
              Código ou ID do certificado
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="cert-validation-code"
                type="text"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Ex.: UUID ou código de verificação"
                className="flex-1 h-10 px-3.5 rounded-xl border border-neutral-300 text-sm font-mono text-neutral-900 placeholder:font-sans placeholder:text-neutral-400 focus:outline-none focus:border-[#044722] focus:ring-2 focus:ring-[#29B864]/25"
              />
              <button
                type="submit"
                disabled={loading}
                className="h-10 px-4 rounded-xl bg-[#29B864] hover:bg-[#229E55] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-65 whitespace-nowrap"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Validando...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Validar</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs sm:text-sm text-red-800 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="rounded-xl border border-[#29B864]/45 bg-[#ECFDF3]/70 p-4 space-y-3">
              <div className="flex items-center gap-2 text-[#044722] font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-[#0B6B35] shrink-0" />
                <span>Certificado Autêntico e Válido</span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
                <div>
                  <dt className="text-neutral-500 font-medium">Participante</dt>
                  <dd className="text-neutral-900 font-semibold">
                    {result.participantName || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-500 font-medium">Instituição</dt>
                  <dd className="text-neutral-900 font-semibold">
                    {result.institution || 'IFCE'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-neutral-500 font-medium">Evento / Atividade</dt>
                  <dd className="text-neutral-900 font-semibold">
                    {result.activityName || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-500 font-medium">Carga horária</dt>
                  <dd className="text-neutral-900 font-semibold">
                    {formatWorkloadFromMinutes(result.workloadMinutes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-500 font-medium">Data de emissão</dt>
                  <dd className="text-neutral-900 font-semibold">
                    {result.issuedAt ? formatDateTimeBR(result.issuedAt) : '—'}
                  </dd>
                </div>
                {(result.startDate || result.endDate) && (
                  <div className="sm:col-span-2">
                    <dt className="text-neutral-500 font-medium">Período da atividade</dt>
                    <dd className="text-neutral-900 font-semibold">
                      {formatDateBR(result.startDate)}
                      {result.endDate && result.endDate !== result.startDate
                        ? ` a ${formatDateBR(result.endDate)}`
                        : ''}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
