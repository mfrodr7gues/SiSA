import {
  CertificateValidationResult,
  IssuedCertificate,
  PaginatedResponse,
} from '../types/events';
import { apiDownloadBlob, apiRequest } from './httpClient';
import {
  mapApiCertificate,
  mapApiCertificateValidation,
  mapPaginatedResponse,
} from './mappers';

export async function listMyCertificates(
  params?: { page?: number },
  signal?: AbortSignal
): Promise<PaginatedResponse<IssuedCertificate>> {
  const data = await apiRequest<unknown>('/certificados/', {
    method: 'GET',
    query: { page: params?.page },
    signal,
  });
  return mapPaginatedResponse(data, mapApiCertificate);
}

export async function getCertificate(
  id: string,
  signal?: AbortSignal
): Promise<IssuedCertificate> {
  const data = await apiRequest<unknown>(`/certificados/${encodeURIComponent(id)}/`, {
    method: 'GET',
    signal,
  });
  return mapApiCertificate(data);
}

export async function downloadCertificatePdf(
  id: string
): Promise<{ blob: Blob; filename: string }> {
  return apiDownloadBlob(`/certificados/${encodeURIComponent(id)}/baixar/`, {
    method: 'GET',
    fallbackFilename: `certificado-sisa-${id}.pdf`,
  });
}

export async function validateCertificatePublic(
  certificateIdOrCode: string,
  signal?: AbortSignal
): Promise<CertificateValidationResult> {
  const cleanId = certificateIdOrCode.trim();
  const data = await apiRequest<unknown>(
    `/certificados/validar/${encodeURIComponent(cleanId)}/`,
    {
      method: 'GET',
      auth: false,
      skipAuthRefresh: true,
      signal,
    }
  );
  return mapApiCertificateValidation(data);
}
