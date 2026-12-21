import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';

import { GATEWAY_ENDPOINT_MISSING_MESSAGE, apiErrorMessage, tooManyAttemptsMessage } from './api-error';

function tooMany(retryAfter?: string): HttpErrorResponse {
  return new HttpErrorResponse({
    status: 429,
    error: { detail: 'Request was throttled.' },
    headers: retryAfter ? new HttpHeaders({ 'Retry-After': retryAfter }) : new HttpHeaders(),
  });
}

describe('mensagens de erro da API', () => {
  it('429 diz quanto tempo esperar, em minutos', () => {
    expect(tooManyAttemptsMessage(tooMany('1800'))).toBe(
      'Muitas tentativas. Aguarde 30 minutos e tente de novo.'
    );
    expect(tooManyAttemptsMessage(tooMany('45'))).toBe(
      'Muitas tentativas. Aguarde um minuto e tente de novo.'
    );
  });

  it('429 sem Retry-After', () => {
    expect(tooManyAttemptsMessage(tooMany())).toBe(
      'Muitas tentativas. Aguarde alguns minutos e tente de novo.'
    );
  });

  it('apiErrorMessage usa a mensagem do 429 em vez do texto do DRF', () => {
    expect(apiErrorMessage(tooMany('120'))).toBe(
      'Muitas tentativas. Aguarde 2 minutos e tente de novo.'
    );
  });

  it('operação não cadastrada no manifold vira um aviso para sincronizar', () => {
    const missing = new HttpErrorResponse({ status: 404, error: { detail: 'Endpoint técnico não encontrado.' } });
    expect(apiErrorMessage(missing)).toBe(GATEWAY_ENDPOINT_MISSING_MESSAGE);
    const other = new HttpErrorResponse({ status: 404, error: { detail: 'Orçamento não encontrado.' } });
    expect(apiErrorMessage(other)).toBe('Orçamento não encontrado.');
  });

  it('mantém as mensagens de 400 do motor', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { code: 'INVALID_REQUEST', message: 'x', details: { code: ['Você já tem um projeto com este código.'] } },
    });
    expect(apiErrorMessage(error)).toBe('code: Você já tem um projeto com este código.');
  });
});
