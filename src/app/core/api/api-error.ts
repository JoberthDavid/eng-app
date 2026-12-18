import { HttpErrorResponse } from '@angular/common/http';

/*
 * 429 do manifold (limite de tentativas no login, 2FA, convite e nova
 * senha). O Retry-After diz em quantos segundos tentar de novo.
 */
export function tooManyAttemptsMessage(error: HttpErrorResponse): string {
  const seconds = Number(error.headers?.get('Retry-After'));
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
  }
  const minutes = Math.ceil(seconds / 60);
  return minutes <= 1
    ? 'Muitas tentativas. Aguarde um minuto e tente de novo.'
    : `Muitas tentativas. Aguarde ${minutes} minutos e tente de novo.`;
}

/*
 * 404 do próprio manifold quando a operação não está cadastrada nele: o
 * código chegou ao servidor, mas as integrações não foram sincronizadas.
 */
const GATEWAY_ENDPOINT_MISSING = 'Endpoint técnico não encontrado.';
export const GATEWAY_ENDPOINT_MISSING_MESSAGE =
  'Esta função ainda não foi liberada no servidor. Peça ao administrador para ' +
  'sincronizar as integrações no manifold (admin › Integrações › Ambiente).';

/*
 * Mensagem legível para um erro das operações do gateway.
 *
 * Os motores respondem:
 *   400 -> { code, message, details: { campo: [mensagens] } }
 *   403, 404, 409 -> { detail }
 * As rotas próprias do manifold (equipes, convite) usam o formato do DRF:
 *   400 -> { campo: [mensagens] }
 */
export function apiErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Erro inesperado.';
  }

  if (error.status === 0) {
    return 'Não foi possível falar com o servidor.';
  }

  if (error.status === 429) {
    return tooManyAttemptsMessage(error);
  }

  const body: unknown = error.error;

  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;

    if (record['details'] && typeof record['details'] === 'object') {
      const messages = Object.entries(
        record['details'] as Record<string, unknown>
      ).map(([field, value]) =>
        `${field}: ${Array.isArray(value) ? value.join(' ') : String(value)}`
      );

      if (messages.length > 0) {
        return messages.join(' · ');
      }
    }

    if (error.status === 404 && record['detail'] === GATEWAY_ENDPOINT_MISSING) {
      return GATEWAY_ENDPOINT_MISSING_MESSAGE;
    }

    for (const key of ['detail', 'message']) {
      if (typeof record[key] === 'string') {
        return record[key] as string;
      }
    }

    const fieldMessages = Object.values(record)
      .flatMap(value => Array.isArray(value) ? value : [])
      .filter((value): value is string => typeof value === 'string');

    if (fieldMessages.length > 0) {
      return fieldMessages.join(' ');
    }
  }

  return `Erro ${error.status} ao falar com o servidor.`;
}
