import {
  Component,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { tooManyAttemptsMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { AuthenticationStatus } from '../../../core/auth/auth.models';
import { refreshView } from '../../../core/view/refresh-view';

@Component({
  selector: 'app-login-page',
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './login-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './login-page.component.scss',
})
export class LoginPageComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  // ------------------------------------------------------------
  // Dependências da página
  // ------------------------------------------------------------

  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  // ------------------------------------------------------------
  // Estado da interface
  // ------------------------------------------------------------

  // Indica se uma requisição está em andamento.
  loading = false;

  // Mensagem de erro apresentada ao usuário.
  errorMessage = '';

  // ------------------------------------------------------------
  // Formulário de login
  // ------------------------------------------------------------

  loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],

    password: ['', [Validators.required]],
  });

  // ------------------------------------------------------------
  // Envio do formulário
  // ------------------------------------------------------------

  submit(): void {
    // Limpa mensagens anteriores.
    this.errorMessage = '';

    // Se o formulário for inválido, não envia nada.
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.loading = true;

    const credentials = this.loginForm.getRawValue();

    // ----------------------------------------------------------
    // Chamada ao AuthService
    //
    // O AuthService é quem conhece o endpoint do Manifold.
    // A página não precisa conhecer a URL da API.
    // ----------------------------------------------------------

    this.authService.login(credentials).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        this.loading = false;

        // ------------------------------------------------------
        // Login normal
        // ------------------------------------------------------

        if (response.status === 'AUTHENTICATED') {
          // Busca os dados do usuário autenticado.
          //
          // O interceptor adicionará automaticamente:
          //
          // Authorization: Bearer <token>
          //
          // à requisição /me/.
          this.authService.me().pipe(refreshView(this.cdr)).subscribe({
            next: () => {
              this.router.navigateByUrl(this.authService.takeReturnUrl());
            },

            error: () => {
              this.errorMessage =
                'Login realizado, mas não foi possível carregar os dados do usuário.';
            },
          });

          return;
        }

        // ------------------------------------------------------
        // Login exige segundo fator
        // ------------------------------------------------------

        if (response.status === 'TWO_FACTOR_REQUIRED') {
          this.router.navigate(['/2fa']);
          return;
        }

        // ------------------------------------------------------
        // Outros estados retornados pela API
        // ------------------------------------------------------

        this.handleAuthenticationStatus(response.status);
      },

      error: (error) => {
        this.loading = false;

        // ------------------------------------------------------
        // Erros HTTP
        // ------------------------------------------------------

        if (error.status === 401) {
          this.errorMessage = 'E-mail ou senha inválidos.';
          return;
        }

        if (error.status === 403) {
          this.errorMessage =
            'Usuário inativo ou sem permissão para acessar o sistema.';
          return;
        }

        if (error.status === 0) {
          this.errorMessage = 'Não foi possível conectar ao servidor.';
          return;
        }

        if (error.status === 429) {
          this.errorMessage = tooManyAttemptsMessage(error);
          return;
        }

        this.errorMessage =
          'Não foi possível realizar o login. Tente novamente.';
      },
    });
  }

  // ------------------------------------------------------------
  // Tratamento dos estados retornados pelo Manifold
  // ------------------------------------------------------------

  private handleAuthenticationStatus(status: AuthenticationStatus): void {
    switch (status) {
      case 'INVALID_CREDENTIALS':
        this.errorMessage = 'E-mail ou senha inválidos.';
        break;

      case 'INACTIVE_USER':
        this.errorMessage = 'Este usuário está inativo.';
        break;

      case 'EMAIL_DELIVERY_FAILED':
        this.errorMessage = 'Não foi possível enviar o código de autenticação.';
        break;

      default:
        this.errorMessage = 'Não foi possível concluir a autenticação.';
        break;
    }
  }
}
