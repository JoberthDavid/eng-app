/*
 * Ambiente de produção.
 *
 * manifoldApiUrl é a origem do manifold-api (gateway), sem barra no fim.
 * Ainda não há domínio de produção: por ora aponta para o gateway local
 * (porta 8000). No deploy, troque pela origem real, por exemplo
 * 'https://manifold.exemplo.com.br', ou deixe vazio se o front e o
 * gateway forem servidos pelo mesmo domínio. Não é segredo: vai no bundle.
 */
export const environment = {
  production: true,
  manifoldApiUrl: 'http://127.0.0.1:8000'
};
