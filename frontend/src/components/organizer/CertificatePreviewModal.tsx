import React, { useState } from 'react';
import {
  AlertCircleIcon,
  AwardIcon,
  CloseIcon,
  DownloadIcon,
  SpinnerIcon,
} from '../NativeIcons';
import { IssuedCertificate } from '../../types/events';
import {
  ApiError,
  certificatesApi,
  formatDateBR,
  formatWorkloadFromMinutes,
  triggerBlobDownload,
} from '../../api';
import { AgoraEmblem } from '../SisaLogo';

interface CertificatePreviewModalProps {
  certificate: IssuedCertificate;
  onClose: () => void;
  onDownloaded?: () => void;
}

export const CertificatePreviewModal: React.FC<CertificatePreviewModalProps> = ({
  certificate,
  onClose,
  onDownloaded,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const handleDownload = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const { blob, filename } = await certificatesApi.downloadCertificatePdf(
        certificate.id
      );
      triggerBlobDownload(blob, filename);
      onDownloaded?.();
    } catch (err) {
      if (err instanceof ApiError) {
        setDownloadError(
          err.status === 404
            ? 'Arquivo PDF do certificado ainda não está disponível para download.'
            : err.message
        );
      } else {
        setDownloadError('Falha ao baixar o arquivo PDF do certificado.');
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cert-preview-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-neutral-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between bg-[#F7F8F7]">
          <div className="flex items-center gap-2">
            <AwardIcon className="w-5 h-5 text-[#084724]" />
            <h2 id="cert-preview-title" className="text-base font-bold text-neutral-950">
              Visualizar Certificado
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar visualização do certificado"
            className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-200/70 hover:text-neutral-900"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto bg-[#F3F5F4] space-y-3">
          {downloadError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-start gap-2"
            >
              <AlertCircleIcon className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{downloadError}</span>
            </div>
          )}

          <div className="bg-white border-4 border-double border-[#084724] rounded-xl p-6 sm:p-10 text-center shadow-sm">
            <div className="flex flex-col items-center">
              <AgoraEmblem size={46} />
              <p className="mt-2 text-[11px] font-bold uppercase tracking-wider text-[#084724]">
                {certificate.instituicao ||
                  'Instituto Federal de Educação, Ciência e Tecnologia do Ceará — Campus Cedro'}
              </p>
            </div>

            <h3 className="mt-5 text-2xl sm:text-3xl font-extrabold tracking-[0.18em] text-[#084724]">
              CERTIFICADO
            </h3>

            <p className="mt-5 text-sm text-neutral-600">Certificamos que</p>
            <p className="mt-1.5 text-xl sm:text-2xl font-bold text-neutral-950">
              {certificate.participanteNome}
            </p>

            <p className="mt-4 text-sm sm:text-[15px] leading-relaxed text-neutral-700 max-w-xl mx-auto">
              participou da atividade{' '}
              <strong className="text-neutral-950">{certificate.eventoTitulo}</strong>
              {certificate.local ? (
                <>
                  , realizada em <strong className="text-neutral-950">{certificate.local}</strong>
                </>
              ) : null}
              {certificate.dataInicio ? (
                <>
                  , no período de{' '}
                  <strong className="text-neutral-950 tabular-nums">
                    {formatDateBR(certificate.dataInicio)}
                  </strong>
                  {certificate.dataFim && certificate.dataFim !== certificate.dataInicio ? (
                    <>
                      {' '}a{' '}
                      <strong className="text-neutral-950 tabular-nums">
                        {formatDateBR(certificate.dataFim)}
                      </strong>
                    </>
                  ) : null}
                </>
              ) : null}
              , promovida através da plataforma <strong className="text-[#084724]">SiSA</strong>,
              com carga horária total de{' '}
              <strong className="text-neutral-950 tabular-nums">
                {formatWorkloadFromMinutes(certificate.cargaHorariaMinutos)}
              </strong>
              .
            </p>

            <div className="mt-8 pt-6 border-t border-neutral-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs text-neutral-700">
              <div>
                <p className="font-bold text-neutral-900">{certificate.organizadorNome}</p>
                <p className="text-neutral-500">Organizador Responsável</p>
              </div>
              <div>
                <p className="font-bold text-neutral-900">
                  {certificate.instituicao || 'IFCE Campus Cedro'}
                </p>
                <p className="text-neutral-500 tabular-nums">
                  Emitido em {certificate.dataEmissao || '—'}
                </p>
              </div>
            </div>

            <div className="mt-6 inline-block rounded-lg bg-[#F2F5F3] border border-[#0E6935]/20 px-3.5 py-1.5 text-[11px] font-mono text-neutral-700">
              Código de autenticidade: <strong>{certificate.codigoValidacao}</strong>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-neutral-200 bg-white flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="h-9 px-4 rounded-lg bg-[#0B532B] text-white text-xs font-semibold hover:bg-[#083D1F] disabled:opacity-65 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            {downloading ? (
              <>
                <SpinnerIcon className="w-4 h-4" />
                <span>Baixando PDF...</span>
              </>
            ) : (
              <>
                <DownloadIcon className="w-4 h-4" />
                <span>Baixar certificado (PDF)</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
