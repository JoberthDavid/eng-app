import {
  Injectable,
  computed,
  inject,
  signal
} from '@angular/core';

import {
  HttpClient
} from '@angular/common/http';

import {
  BehaviorSubject,
  Observable,
  catchError,
  finalize,
  of,
  shareReplay,
  tap
} from 'rxjs';

import {
  AuthenticatedUser,
  AuthenticationResponse,
  InviteInfo,
  LoginRequest,
  TwoFactorVerifyRequest,
  PendingTwoFactor
} from './auth.models';
import {
  manifoldUrl
} from '../api/api-url';



/*
 * ============================================================
 * CONFIGURAÇÃO DO MANIFOLD
 * ============================================================
 *
 * TEMPORARIAMENTE deixamos a URL centralizada aqui.
 *
 * IMPORTANTE:
 *
 * Esta é a URL do MANIFOLD.
 *
 * Não colocaremos aqui URLs de:
 *
 * - SICRO
 * - VGEO
 * - composition-engine
 * - pricebook-engine
 * - budget-engine
 *
 * O ENG-APP conhece somente o Manifold.
 *
 * A origem do Manifold vem de environment.ts
 * (ver core/api/api-url.ts).
 * ============================================================
 */

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  /*
   * HttpClient é o mecanismo usado para conversar
   * com o manifold-api.
   */
  private readonly http = inject(HttpClient);


  /*
   * ==========================================================
   * ESTADO DO USUÁRIO
   * ==========================================================
   *
   * BehaviorSubject permite que qualquer parte da aplicação
   * saiba imediatamente quem está autenticado.
   *
   * Inicialmente não sabemos quem é o usuário.
   */
  private readonly currentUserSubject =
    new BehaviorSubject<AuthenticatedUser | null>(null);


  /**
   * Observable público do usuário autenticado.
   *
   * Componentes podem observar:
   *
   * authService.currentUser$
   */
  readonly currentUser$ =
    this.currentUserSubject.asObservable();


  /** Usuário (com grupos, equipes e permissões) para templates e computeds. */
  readonly user = signal<AuthenticatedUser | null>(null);

  private readonly permissionSet = computed(() =>
    new Set(this.user()?.permissions ?? [])
  );


  /**
   * O manifold libera esta operação para o usuário?
   * ('budget-engine/criar-projeto'). Superusuário pode tudo. O gateway
   * confere de novo: isto só esconde menus e botões.
   */
  can(operation: string): boolean {
    const user = this.user();
    if (!user) {
      return false;
    }
    return !!user.is_superuser || this.permissionSet().has(operation);
  }

  /**
   * Para esconder botões de gravação: antes de o /me chegar, não esconde
   * (o gateway confere de novo); depois, vale a permissão do grupo. Assim
   * o Revisor não vê botões que o backend recusaria.
   */
  allows(operation: string): boolean {
    return !this.user() || this.can(operation);
  }

  canAny(...operations: string[]): boolean {
    return operations.some(operation => this.can(operation));
  }

  /**
   * Usuário para o guard: o já carregado ou um /me (um só por vez). Falha
   * vira null: a tela abre e o interceptor cuida do 401.
   */
  ensureUser(): Observable<AuthenticatedUser | null> {
    const user = this.user();
    if (user) {
      return of(user);
    }

    this.pendingMe ??= this.me().pipe(
      catchError(() => of(null)),
      finalize(() => {
        this.pendingMe = null;
      }),
      shareReplay(1)
    );

    return this.pendingMe;
  }

  private pendingMe: Observable<AuthenticatedUser | null> | null = null;


  // ==========================================================
  // VOLTA À PÁGINA DEPOIS DO LOGIN
  // ==========================================================

  private readonly RETURN_URL_KEY = 'eng_app_return_url';

  /** Guarda a página pedida sem sessão (ou com a sessão vencida). */
  rememberReturnUrl(url: string): void {
    if (isSafeReturnUrl(url)) {
      sessionStorage.setItem(this.RETURN_URL_KEY, url);
    }
  }

  /** Para onde ir depois do login: a página guardada ou a tela inicial. */
  takeReturnUrl(): string {
    const url = sessionStorage.getItem(this.RETURN_URL_KEY);
    sessionStorage.removeItem(this.RETURN_URL_KEY);
    return url && isSafeReturnUrl(url) ? url : this.homePath();
  }

  /** Primeira tela que o usuário pode usar (Cotador cai nas cotações). */
  homePath(): string {
    if (this.can('budget-engine/listar-projetos')) {
      return '/projetos';
    }
    if (this.can('budget-engine/listar-cotacoes')) {
      return '/cotacao-materiais';
    }
    return '/projetos';
  }


  // ==========================================================
  // CONVITE E SENHA (links por e-mail)
  // ==========================================================

  getInvite(token: string): Observable<InviteInfo> {
    return this.http.get<InviteInfo>(manifoldUrl('/api/auth/invite/'), { params: { token } });
  }

  acceptInvite(body: { token: string; password: string; first_name?: string; last_name?: string }): Observable<unknown> {
    return this.http.post(manifoldUrl('/api/auth/invite/'), body);
  }

  requestPasswordReset(email: string): Observable<{ detail: string }> {
    return this.http.post<{ detail: string }>(manifoldUrl('/api/auth/password/reset/'), { email });
  }

  confirmPasswordReset(token: string, password: string): Observable<unknown> {
    return this.http.post(manifoldUrl('/api/auth/password/reset/confirm/'), { token, password });
  }


  /*
   * ==========================================================
   * DESAFIO 2FA
   * ==========================================================
   *
   * Quando o Manifold responder:
   *
   * TWO_FACTOR_REQUIRED
   *
   * guardaremos temporariamente o challenge_id.
   *
   * Esse valor não é uma sessão.
   *
   * Ele serve apenas para concluir a autenticação.
   */
  private readonly pendingTwoFactorSubject =
    new BehaviorSubject<PendingTwoFactor | null>(null);


  readonly pendingTwoFactor$ =
    this.pendingTwoFactorSubject.asObservable();


  /*
   * ==========================================================
   * STORAGE
   * ==========================================================
   *
   * Nesta primeira etapa vamos usar sessionStorage.
   *
   * Isso significa que o token fica associado à sessão
   * daquela aba/janela do navegador e não é persistido
   * como uma preferência permanente.
   *
   * O token é tratado como credencial opaca.
   *
   * Não tentamos decodificá-lo.
   */
  private readonly TOKEN_KEY = 'eng_app_session_token';


  /**
   * Realiza login no Manifold.
   *
   * Endpoint:
   *
   * POST /api/auth/login/
   */
  login(
    credentials: LoginRequest
  ): Observable<AuthenticationResponse> {

    return this.http
      .post<AuthenticationResponse>(
        manifoldUrl('/api/auth/login/'),
        credentials
      )
      .pipe(

        tap(response => {

          /*
           * Caso o backend diga que precisamos de 2FA,
           * guardamos o challenge_id.
           */
          if (
            response.status === 'TWO_FACTOR_REQUIRED' &&
            response.challenge_id
          ) {

            this.pendingTwoFactorSubject.next({
              challenge_id: response.challenge_id,
              attempts_remaining:
                response.attempts_remaining
            });

            return;
          }


          /*
           * Caso a autenticação tenha terminado diretamente,
           * recebemos o session token.
           */
          if (
            response.status === 'AUTHENTICATED' &&
            response.token
          ) {

            this.storeToken(response.token);

            /*
             * O desafio 2FA deixa de existir.
             */
            this.pendingTwoFactorSubject.next(null);
          }

        })
      );
  }


  /**
   * Valida o código 2FA.
   *
   * Endpoint:
   *
   * POST /api/auth/2fa/verify/
   */
  verifyTwoFactor(
    request: TwoFactorVerifyRequest
  ): Observable<AuthenticationResponse> {

    return this.http
      .post<AuthenticationResponse>(
        manifoldUrl('/api/auth/2fa/verify/'),
        request
      )
      .pipe(

        tap(response => {

          /*
           * Se o código ainda estiver errado, mas o desafio
           * continuar ativo, atualizamos as tentativas restantes.
           */
          if (
            response.status === 'TWO_FACTOR_INVALID_CODE'
          ) {

            const currentChallenge =
              this.pendingTwoFactorSubject.value;

            if (currentChallenge) {

              this.pendingTwoFactorSubject.next({
                challenge_id:
                  currentChallenge.challenge_id,

                attempts_remaining:
                  response.attempts_remaining
              });
            }

            return;
          }


          /*
           * Quando o Manifold autenticar o usuário,
           * recebemos o session token.
           */
          if (
            response.status === 'AUTHENTICATED' &&
            response.token
          ) {

            this.storeToken(response.token);

            /*
             * O challenge já foi consumido.
             */
            this.pendingTwoFactorSubject.next(null);
          }

        })
      );
  }


  /**
   * Consulta o usuário atualmente autenticado.
   *
   * Endpoint:
   *
   * GET /api/auth/me/
   *
   * IMPORTANTE:
   *
   * Não precisamos colocar o Authorization aqui.
   *
   * O auth.interceptor fará isso automaticamente.
   */
  me(): Observable<AuthenticatedUser> {

    return this.http
      .get<AuthenticatedUser>(
        manifoldUrl('/api/auth/me/')
      )
      .pipe(

        tap(user => {

          /*
           * O Manifold confirmou quem somos.
           */
          this.currentUserSubject.next(user);

          /*
           * Grupos, equipes e permissões: menus, botões e a tela inicial.
           */
          this.user.set(user);

        })
      );
  }


  /**
   * Faz logout da sessão atual.
   *
   * Endpoint:
   *
   * POST /api/auth/logout/
   */
  logout(): Observable<unknown> {

    return this.http
      .post(
        manifoldUrl('/api/auth/logout/'),
        {}
      )
      .pipe(

        tap(() => {

          /*
           * Só limpamos o frontend depois que o Manifold
           * confirmar o logout.
           */
          this.clearSession();

        })
      );
  }


  /**
   * Retorna o token atualmente armazenado.
   *
   * O token é tratado como string opaca.
   */
  getToken(): string | null {

    return sessionStorage.getItem(
      this.TOKEN_KEY
    );
  }


  /**
   * Indica se o frontend possui uma sessão.
   *
   * ATENÇÃO:
   *
   * Isto não significa que a sessão ainda seja válida.
   *
   * Quem confirma a validade é o Manifold.
   *
   * Por isso /me continua sendo importante.
   */
  isAuthenticated(): boolean {

    return !!this.getToken();
  }

    /**
   * Retorna o desafio 2FA atualmente pendente.
   *
   * O componente não acessa diretamente o BehaviorSubject.
   */
  getPendingTwoFactor(): PendingTwoFactor | null {

    return this.pendingTwoFactorSubject.value;
  }

  /**
   * Remove toda informação de sessão do frontend.
   */
  clearSession(): void {

    sessionStorage.removeItem(
      this.TOKEN_KEY
    );

    this.currentUserSubject.next(null);

    this.user.set(null);

    this.pendingTwoFactorSubject.next(null);
  }


  /**
   * Guarda o session token retornado pelo Manifold.
   */
  private storeToken(token: string): void {

    sessionStorage.setItem(
      this.TOKEN_KEY,
      token
    );
  }

}


/**
 * Só caminhos internos (nada de "//outro-site" nem "https://") e nunca as
 * telas de login, que levariam de volta ao login.
 */
export function isSafeReturnUrl(url: string): boolean {
  return url.startsWith('/')
    && !url.startsWith('//')
    && !/^\/(login|2fa|convite|esqueci-senha|redefinir-senha)(\/|\?|$)/.test(url);
}
