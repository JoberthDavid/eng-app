import {
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import { AuthService } from '../../../core/auth/auth.service';
import { apiErrorMessage } from '../../../core/api/api-error';
import { refreshView } from '../../../core/view/refresh-view';

/** Mensagens das regras de senha do Django ({"password": [...]}) ou o detail. */
export function passwordErrors(error: unknown): string[] {
  if (
    error instanceof HttpErrorResponse &&
    Array.isArray(error.error?.password)
  ) {
    return error.error.password as string[];
  }
  return [apiErrorMessage(error)];
}

/**
 * Convite (/convite?token=): a pessoa convidada pelo admin cria a senha e
 * ativa a conta. Depois entra pelo login, com o código por e-mail.
 */
@Component({
  selector: 'app-invite-page',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-header">
          <div class="auth-mark" aria-hidden="true">ENG</div>
          <h1>Criar senha</h1>
          @if (email) {
            <p>
              Convite para <strong>{{ email }}</strong
              >.
            </p>
          }
        </div>

        @if (loading) {
          <p role="status">Conferindo o convite…</p>
        } @else if (invalid) {
          <div class="alert alert--danger" role="alert">{{ invalid }}</div>
          <div class="auth-footer">
            <a routerLink="/login">Ir para o login</a>
          </div>
        } @else if (done) {
          <div
            class="alert alert--success"
            role="status"
            data-testid="invite-done"
          >
            Conta ativada. Entre com o seu e-mail e a senha criada; um código
            chegará por e-mail.
          </div>
          <div class="auth-footer"><a routerLink="/login">Entrar</a></div>
        } @else {
          <form (ngSubmit)="submit()" novalidate>
            <div class="form-field">
              <label for="first-name">Nome</label>
              <input
                id="first-name"
                name="firstName"
                [(ngModel)]="firstName"
                autocomplete="given-name"
              />
            </div>
            <div class="form-field">
              <label for="last-name">Sobrenome</label>
              <input
                id="last-name"
                name="lastName"
                [(ngModel)]="lastName"
                autocomplete="family-name"
              />
            </div>
            <div class="form-field">
              <label for="password">Senha</label>
              <input
                id="password"
                name="password"
                type="password"
                [(ngModel)]="password"
                autocomplete="new-password"
              />
            </div>
            <div class="form-field">
              <label for="password2">Confirme a senha</label>
              <input
                id="password2"
                name="password2"
                type="password"
                [(ngModel)]="password2"
                autocomplete="new-password"
              />
            </div>
            @for (message of errors; track $index) {
              <div class="alert alert--danger" role="alert">{{ message }}</div>
            }
            <button
              type="submit"
              class="primary-action button-block"
              [disabled]="saving"
            >
              {{ saving ? 'Salvando…' : 'Criar senha e ativar' }}
            </button>
          </form>
        }
      </div>
    </div>
  `,
})
export class InvitePageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly auth = inject(AuthService);

  private readonly route = inject(ActivatedRoute);

  readonly token = this.route.snapshot.queryParamMap.get('token') ?? '';

  email = '';
  firstName = '';
  lastName = '';
  password = '';
  password2 = '';

  loading = true;
  saving = false;
  done = false;
  invalid = '';
  errors: string[] = [];

  ngOnInit(): void {
    if (!this.token) {
      this.loading = false;
      this.invalid = 'Link de convite incompleto.';
      return;
    }
    this.auth.getInvite(this.token).pipe(refreshView(this.cdr)).subscribe({
      next: (info) => {
        this.loading = false;
        this.email = info.email;
        this.firstName = info.first_name;
        this.lastName = info.last_name;
      },
      error: (error) => {
        this.loading = false;
        this.invalid = apiErrorMessage(error);
      },
    });
  }

  submit(): void {
    this.errors = [];
    if (!this.password || this.password !== this.password2) {
      this.errors = ['As senhas não conferem.'];
      return;
    }
    this.saving = true;
    this.auth
      .acceptInvite({
        token: this.token,
        password: this.password,
        first_name: this.firstName,
        last_name: this.lastName,
      })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: () => {
          this.saving = false;
          this.done = true;
        },
        error: (error) => {
          this.saving = false;
          this.errors = passwordErrors(error);
        },
      });
  }
}

/** Esqueci a senha (/esqueci-senha): pede o link por e-mail. */
@Component({
  selector: 'app-forgot-password-page',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-header">
          <div class="auth-mark" aria-hidden="true">ENG</div>
          <h1>Esqueci a senha</h1>
          <p>Informe o seu e-mail para receber um link de redefinição.</p>
        </div>

        @if (sent) {
          <div
            class="alert alert--success"
            role="status"
            data-testid="reset-sent"
          >
            {{ sent }}
          </div>
        } @else {
          <form (ngSubmit)="submit()" novalidate>
            <div class="form-field">
              <label for="email">E-mail</label>
              <input
                id="email"
                name="email"
                type="email"
                [(ngModel)]="email"
                autocomplete="username"
              />
            </div>
            @if (error) {
              <div class="alert alert--danger" role="alert">{{ error }}</div>
            }
            <button
              type="submit"
              class="primary-action button-block"
              [disabled]="saving || !email.trim()"
            >
              {{ saving ? 'Enviando…' : 'Enviar link' }}
            </button>
          </form>
        }
        <div class="auth-footer">
          <a routerLink="/login">Voltar ao login</a>
        </div>
      </div>
    </div>
  `,
})
export class ForgotPasswordPageComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly auth = inject(AuthService);

  email = '';
  saving = false;
  sent = '';
  error = '';

  submit(): void {
    this.saving = true;
    this.error = '';
    this.auth.requestPasswordReset(this.email.trim()).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        this.saving = false;
        this.sent = response.detail;
      },
      error: (error) => {
        this.saving = false;
        this.error = apiErrorMessage(error);
      },
    });
  }
}

/** Redefinir senha (/redefinir-senha?token=): link de 1 hora. */
@Component({
  selector: 'app-reset-password-page',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="auth-page">
      <div class="auth-card">
        <div class="auth-header">
          <div class="auth-mark" aria-hidden="true">ENG</div>
          <h1>Nova senha</h1>
          <p>As sessões abertas serão encerradas.</p>
        </div>

        @if (done) {
          <div
            class="alert alert--success"
            role="status"
            data-testid="reset-done"
          >
            Senha alterada. Entre com a nova senha.
          </div>
        } @else {
          <form (ngSubmit)="submit()" novalidate>
            <div class="form-field">
              <label for="password">Nova senha</label>
              <input
                id="password"
                name="password"
                type="password"
                [(ngModel)]="password"
                autocomplete="new-password"
              />
            </div>
            <div class="form-field">
              <label for="password2">Confirme a senha</label>
              <input
                id="password2"
                name="password2"
                type="password"
                [(ngModel)]="password2"
                autocomplete="new-password"
              />
            </div>
            @for (message of errors; track $index) {
              <div class="alert alert--danger" role="alert">{{ message }}</div>
            }
            <button
              type="submit"
              class="primary-action button-block"
              [disabled]="saving || !token"
            >
              {{ saving ? 'Salvando…' : 'Salvar senha' }}
            </button>
          </form>
        }
        <div class="auth-footer">
          <a routerLink="/login">Ir para o login</a>
        </div>
      </div>
    </div>
  `,
})
export class ResetPasswordPageComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly auth = inject(AuthService);

  private readonly route = inject(ActivatedRoute);

  readonly token = this.route.snapshot.queryParamMap.get('token') ?? '';

  password = '';
  password2 = '';
  saving = false;
  done = false;
  errors: string[] = this.token
    ? []
    : ['Link de redefinição incompleto. Peça um novo.'];

  submit(): void {
    this.errors = [];
    if (!this.password || this.password !== this.password2) {
      this.errors = ['As senhas não conferem.'];
      return;
    }
    this.saving = true;
    this.auth.confirmPasswordReset(this.token, this.password).pipe(refreshView(this.cdr)).subscribe({
      next: () => {
        this.saving = false;
        this.done = true;
        this.auth.clearSession();
      },
      error: (error) => {
        this.saving = false;
        this.errors = passwordErrors(error);
      },
    });
  }
}
