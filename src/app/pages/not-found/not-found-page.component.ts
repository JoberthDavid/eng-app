import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

/**
 * Endereço que não existe (rota curinga). Mostra o endereço pedido e leva
 * à tela inicial, em vez de cair nela sem aviso.
 */
@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="not-found" data-testid="not-found">
        <h1>Página não encontrada</h1>
        <p>
          O endereço <code>{{ path }}</code> não existe no sistema. Confira o
          link ou volte para a tela inicial.
        </p>
        <a routerLink="/">Ir para a tela inicial</a>
      </div>
    </div>
  `,
})
export class NotFoundPageComponent {
  readonly path = inject(Router).url;
}
