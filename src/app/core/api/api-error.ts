import { HttpErrorResponse } from '@angular/common/http';

/*
 * Mensagem legível para um erro das operações do gateway.
 *
 * Os motores respondem:
 *   400 -> { code, message, details: { campo: [mensagens] } }
 *   403, 404, 409 -> { detail }
 */
export function apiErrorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'Erro inesperado.';
  }

  if (error.status === 0) {
    return 'Não foi possível falar com o servidor.';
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

    for (const key of ['detail', 'message']) {
      if (typeof record[key] === 'string') {
        return record[key] as string;
      }
    }
  }

  return `Erro ${error.status} ao falar com o servidor.`;
}
