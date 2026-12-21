import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture } from '@angular/core/testing';

/**
 * Nos testes, campos mudados direto no componente (sem evento do template
 * nem resposta com refreshView) não marcam uma tela OnPush. Este helper
 * marca a view do componente e roda a detecção de mudanças.
 */
export function detectOnPush(fixture: ComponentFixture<unknown>): void {
  fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
  fixture.detectChanges();
}
