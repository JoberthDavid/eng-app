import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  viewChild,
} from '@angular/core';

import { IconComponent } from '../../components/icon/icon.component';
import { ConfirmDialogService } from './confirm-dialog.service';

/**
 * Diálogo de confirmação do app (um só, no layout). Usa o <dialog> nativo:
 * modal, Esc cancela, o foco vai para o botão de cancelar e volta para
 * onde estava ao fechar.
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      class="confirm-dialog"
      aria-labelledby="confirm-dialog-message"
      data-testid="confirm-dialog"
      (cancel)="answer(false, $event)"
    >
      @if (service.request(); as request) {
        <p id="confirm-dialog-message" class="confirm-dialog-message">
          {{ request.message }}
        </p>
        <div class="confirm-dialog-actions">
          <button
            type="button"
            class="icon-action outlined"
            data-testid="confirm-dialog-cancel"
            autofocus
            (click)="answer(false)" title="Cancelar" aria-label="Cancelar"><app-icon name="close" /></button>
          <button
            type="button"
            [class]="request.danger ? 'danger-action' : 'primary-action'"
            data-testid="confirm-dialog-confirm"
            (click)="answer(true)"
          >
            {{ request.confirmLabel }}
          </button>
        </div>
      }
    </dialog>
  `,
  styles: `
    .confirm-dialog {
      width: min(440px, calc(100vw - 32px));
      padding: var(--space-5);
      border: var(--border-width) solid var(--color-border);
      border-radius: var(--radius-lg);
      background: var(--color-surface);
      color: var(--color-text);
      box-shadow: var(--shadow-floating);
    }

    .confirm-dialog::backdrop {
      background: rgb(16 32 48 / 45%);
    }

    .confirm-dialog-message {
      margin: 0 0 var(--space-5);
      font-size: var(--font-size-md);
      line-height: 1.5;
    }

    .confirm-dialog-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-2);
    }
  `,
})
export class ConfirmDialogComponent {
  protected readonly service = inject(ConfirmDialogService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const element = this.dialog().nativeElement;
      if (this.service.request()) {
        if (!element.open) {
          element.showModal();
        }
      } else if (element.open) {
        element.close();
      }
    });
  }

  answer(confirmed: boolean, event?: Event): void {
    event?.preventDefault();
    this.service.request()?.answer(confirmed);
  }
}
