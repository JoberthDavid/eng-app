import {
  inject
} from '@angular/core';

import {
  CanActivateFn,
  Router
} from '@angular/router';
import {
  map
} from 'rxjs';

import {
  AuthService
} from './auth.service';


/*
 * ============================================================
 * GUARD DE AUTENTICAÇÃO
 * ============================================================
 *
 * Impede que páginas internas sejam acessadas sem uma
 * sessão local.
 *
 * Fluxo:
 *
 * /projects
 *     ↓
 * AuthGuard
 *     ↓
 * existe token?
 *
 * SIM → continua
 *
 * NÃO → /login
 *
 * IMPORTANTE:
 *
 * O guard não substitui o Manifold.
 *
 * Ele apenas evita navegação obviamente inválida.
 *
 * A validade real da sessão é determinada pelo Manifold.
 * ============================================================
 */

export const authGuard: CanActivateFn = (route, state) => {
  const authService =
    inject(AuthService);
  const router =
    inject(Router);

  /*
   * Sem sessão: login, guardando a página para voltar depois.
   */
  if (!authService.isAuthenticated()) {
    authService.rememberReturnUrl(state.url);
    return router.createUrlTree(['/login']);
  }

  /*
   * Rota com operação (data.operation, uma ou uma lista): o grupo do
   * usuário precisa de pelo menos uma. Sem permissão, vai para a tela
   * inicial dele (o Cotador cai nas cotações) em vez de abrir uma tela que
   * só daria erros. O gateway confere de novo.
   */
  const required = route.data?.['operation'] as string | string[] | undefined;
  if (!required) {
    return true;
  }

  const operations = Array.isArray(required) ? required : [required];

  return authService.ensureUser().pipe(
    map(user => {
      if (!user || authService.canAny(...operations)) {
        return true;
      }
      const home = authService.homePath();
      // A tela inicial também negada (grupo sem projetos nem cotações):
      // Equipes não pede operação, então não há laço.
      return router.parseUrl(state.url.split('?')[0] === home ? '/equipes' : home);
    })
  );
};
