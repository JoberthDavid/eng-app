import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ConfirmDialogComponent } from './confirm-dialog.component';
import { ConfirmDialogService } from './confirm-dialog.service';

describe('diálogo de confirmação', () => {
  let fixture: ComponentFixture<ConfirmDialogComponent>;
  let service: ConfirmDialogService;
  const dialog = () =>
    fixture.nativeElement.querySelector('[data-testid=confirm-dialog]') as HTMLDialogElement;
  const button = (name: string) =>
    fixture.nativeElement.querySelector(`[data-testid=confirm-dialog-${name}]`) as HTMLButtonElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(ConfirmDialogComponent);
    service = TestBed.inject(ConfirmDialogService);
    fixture.detectChanges();
  });

  afterEach(() => {
    if (dialog().open) {
      dialog().close();
    }
  });

  it('abre com a mensagem e responde true ao confirmar', () => {
    const answers: boolean[] = [];
    service.confirm('Excluir o projeto P1?', { danger: true, confirmLabel: 'Excluir' })
      .subscribe((ok) => answers.push(ok));
    fixture.detectChanges();

    expect(dialog().open).toBeTrue();
    expect(dialog().textContent).toContain('Excluir o projeto P1?');
    expect(button('confirm').textContent?.trim()).toBe('Excluir');
    expect(button('confirm').className).toBe('danger-action');

    button('confirm').click();
    fixture.detectChanges();

    expect(answers).toEqual([true]);
    expect(dialog().open).toBeFalse();
    expect(service.request()).toBeNull();
  });

  it('Cancelar e Esc respondem false', () => {
    const answers: boolean[] = [];
    service.confirm('Sair?').subscribe((ok) => answers.push(ok));
    fixture.detectChanges();
    button('cancel').click();

    service.confirm('Sair?').subscribe((ok) => answers.push(ok));
    fixture.detectChanges();
    dialog().dispatchEvent(new Event('cancel', { cancelable: true }));
    fixture.detectChanges();

    expect(answers).toEqual([false, false]);
    expect(dialog().open).toBeFalse();
  });

  it('confirmThen só executa a ação se confirmar', () => {
    const action = jasmine.createSpy('action');
    service.confirmThen('Excluir?', action);
    fixture.detectChanges();
    button('cancel').click();
    expect(action).not.toHaveBeenCalled();

    service.confirmThen('Excluir?', action);
    fixture.detectChanges();
    button('confirm').click();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('um pedido novo cancela o anterior', () => {
    const answers: string[] = [];
    service.confirm('A').subscribe((ok) => answers.push(`A:${ok}`));
    service.confirm('B').subscribe((ok) => answers.push(`B:${ok}`));
    fixture.detectChanges();

    expect(answers).toEqual(['A:false']);
    expect(dialog().textContent).toContain('B');
  });
});
