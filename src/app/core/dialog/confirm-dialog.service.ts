import { ChangeDetectorRef, Injectable, signal } from '@angular/core';
import { Observable } from 'rxjs';

export interface ConfirmOptions {
  /** Texto do botão que confirma. Padrão: "Confirmar". */
  confirmLabel?: string;
  /** Ação destrutiva (excluir, desvincular...): botão em vermelho. */
  danger?: boolean;
}

export interface ConfirmRequest extends Required<ConfirmOptions> {
  message: string;
  answer: (confirmed: boolean) => void;
}

/**
 * Confirmação antes de ações destrutivas, no lugar do confirm() do
 * navegador. O diálogo (ConfirmDialogComponent) fica no layout do app;
 * quem chama recebe true ou false e segue:
 *
 *   this.dialog.confirm('Excluir?', { danger: true })
 *     .subscribe(ok => ok && this.delete());
 *
 * Nos testes, troque a resposta com spyOn(service, 'confirm').
 */
@Injectable({ providedIn: 'root' })
export class ConfirmDialogService {
  private readonly current = signal<ConfirmRequest | null>(null);

  /** Pedido aberto, lido pelo componente do diálogo. */
  readonly request = this.current.asReadonly();

  confirm(message: string, options: ConfirmOptions = {}): Observable<boolean> {
    return new Observable<boolean>((subscriber) => {
      // Um pedido novo fecha o anterior como "cancelado".
      this.current()?.answer(false);
      let answered = false;
      const request: ConfirmRequest = {
        message,
        confirmLabel: options.confirmLabel ?? 'Confirmar',
        danger: options.danger ?? false,
        answer: (confirmed) => {
          if (answered) {
            return;
          }
          answered = true;
          if (this.current() === request) {
            this.current.set(null);
          }
          subscriber.next(confirmed);
          subscriber.complete();
        },
      };
      this.current.set(request);
      return () => request.answer(false);
    });
  }

  /**
   * Atalho: executa `action` só se o usuário confirmar. Por padrão a
   * ação é destrutiva (botão em vermelho). `view` é a tela OnPush de quem
   * chama: ela é marcada para se redesenhar depois da ação.
   */
  confirmThen(
    message: string,
    action: () => void,
    options: ConfirmOptions & { view?: ChangeDetectorRef } = {},
  ): void {
    const { view, ...dialog } = options;
    this.confirm(message, { danger: true, ...dialog }).subscribe(
      (confirmed) => {
        if (confirmed) {
          action();
          view?.markForCheck();
        }
      },
    );
  }
}
