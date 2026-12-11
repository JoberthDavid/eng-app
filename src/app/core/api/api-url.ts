import { environment } from '../../../environments/environment';

/*
 * ============================================================
 * ENDEREÇOS DO GATEWAY (MANIFOLD)
 * ============================================================
 *
 * O eng-app só conversa com o manifold-api. Os motores
 * (budget-engine, composition-engine e pricebook-engine) são
 * alcançados pelas operações do gateway:
 *
 *   /api/integrations/<integração>/<operação>/
 *
 * As operações têm nomes em português (listar-, consultar-,
 * criar-, atualizar-, excluir-, buscar-, calcular-) e são
 * cadastradas pelo script scripts/configurar_ambiente_local.py
 * do manifold-api.
 */

export type IntegrationSlug =
  | 'budget-engine'
  | 'composition-engine'
  | 'pricebook-engine';

/**
 * Origem do gateway, sem barra no fim. Vazio = mesma origem.
 */
export const MANIFOLD_API_URL =
  environment.manifoldApiUrl.replace(/\/+$/, '');

/**
 * Monta uma URL do gateway a partir de um caminho absoluto,
 * por exemplo '/api/auth/login/'.
 */
export function manifoldUrl(path: string): string {
  return `${MANIFOLD_API_URL}${path}`;
}

/**
 * Monta a URL de uma operação de integração do gateway.
 */
export function integrationUrl(
  integration: IntegrationSlug,
  operation: string
): string {
  return manifoldUrl(
    `/api/integrations/${integration}/${operation}/`
  );
}

/**
 * Indica se a URL é do gateway. Só essas requisições recebem o
 * token do usuário: ele nunca deve ir para outro host.
 */
export function isManifoldUrl(url: string): boolean {
  if (MANIFOLD_API_URL) {
    return url.startsWith(`${MANIFOLD_API_URL}/`);
  }

  // Mesma origem: só caminhos relativos ao próprio domínio.
  return url.startsWith('/') && !url.startsWith('//');
}
