/*
 * Ambiente de produção.
 *
 * manifoldApiUrl é a origem do manifold-api (gateway), sem barra no fim.
 * Vazio significa a mesma origem do eng-app: o front e o gateway servidos
 * pelo mesmo domínio (por exemplo, atrás de um proxy reverso). Se o
 * gateway estiver em outro domínio, informe-o aqui, por exemplo
 * 'https://manifold.exemplo.com.br'. Não é segredo: vai no bundle.
 */
export const environment = {
  production: true,
  manifoldApiUrl: ''
};
