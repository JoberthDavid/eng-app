/*
 * Ambiente de produção.
 *
 * manifoldApiUrl é a origem do manifold-api (gateway), sem barra no fim.
 * No Cloudflare Pages, o build (npm run build:cloudflare) grava aqui o
 * valor da variável MANIFOLD_API_URL e recusa endereços que não sejam
 * https (scripts/set-manifold-url.mjs). Sem a variável, grave aqui a
 * origem real. Não é segredo: vai no bundle.
 */
export const environment = {
  production: true,
  manifoldApiUrl: 'https://manifold.orcamentoinfra.com.br'
};
