import { ChangeDetectorRef } from '@angular/core';
import { MonoTypeOperatorFunction, tap } from 'rxjs';

/**
 * Telas OnPush: marca a view para a próxima checagem a cada valor, erro
 * ou fim do observable. Sem isso, a resposta de uma chamada HTTP muda os
 * campos do componente mas a tela só se redesenha no próximo evento.
 *
 *   private readonly cdr = inject(ChangeDetectorRef);
 *   this.api.load().pipe(refreshView(this.cdr)).subscribe(...)
 *
 * O tap roda antes do subscribe na mesma tarefa; a checagem vem depois
 * dela, já com os campos atualizados.
 */
export function refreshView<T>(
  view: ChangeDetectorRef,
): MonoTypeOperatorFunction<T> {
  const mark = () => view.markForCheck();
  return tap({ next: mark, error: mark, complete: mark });
}
