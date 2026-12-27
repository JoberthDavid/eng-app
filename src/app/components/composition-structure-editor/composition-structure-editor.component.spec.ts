import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import {
  ApiCompositionStructure,
  ApiCompositionStructureSummary,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { CompositionStructureEditorComponent } from './composition-structure-editor.component';
import { editableDecimal, groupAfterCode } from './structure-editing';

const SUMMARY: ApiCompositionStructureSummary = {
  id: 9, budget_id: 1, code: '4915757', reference_base_date: '2017-01-01',
  description: 'Tapa buraco com serra corta piso', unit: 'm³',
  production: '0.56', fic: '0.01606', sicro_production: '0.56', sicro_fic: '0.01606',
  changed: false, changed_items: 0, justification: '', updated_by_user_id: null,
  created_at: '', updated_at: '',
};

const STRUCTURE: ApiCompositionStructure = {
  ...SUMMARY,
  budget_status: 'DRAFT',
  used_by_services: ['001'],
  removed: [],
  items: [{
    input_group: 'MO', code: 'P9824', description: 'Servente', unit: 'h', quantity: '6',
    input_use: null, proprietary_item: '', sicro_quantity: '6', sicro_input_use: null, status: 'UNCHANGED',
  }],
} as unknown as ApiCompositionStructure;

describe('CompositionStructureEditorComponent', () => {
  let fixture: ComponentFixture<CompositionStructureEditorComponent>;
  let component: CompositionStructureEditorComponent;
  let api: jasmine.SpyObj<BudgetApiService>;
  let changed: number;

  const text = (testId: string) =>
    (fixture.nativeElement.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null)?.textContent?.trim() ?? null;
  const render = () => {
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
  };

  function setup(results: ApiCompositionStructureSummary[], permissions: string[], status = 'DRAFT'): void {
    api = jasmine.createSpyObj<BudgetApiService>('BudgetApiService', [
      'listCompositionStructures', 'getCompositionStructure', 'copyCompositionStructure',
      'saveCompositionStructure', 'deleteCompositionStructure', 'listOwnItems',
    ]);
    api.listCompositionStructures.and.returnValue(of({ budget_id: 1, budget_status: status, results }));
    api.getCompositionStructure.and.returnValue(of(STRUCTURE));
    api.copyCompositionStructure.and.returnValue(of(STRUCTURE));
    api.saveCompositionStructure.and.returnValue(of({ ...STRUCTURE, production: '0.4', changed: true }));
    api.deleteCompositionStructure.and.returnValue(of(undefined));
    TestBed.configureTestingModule({
      imports: [CompositionStructureEditorComponent],
      providers: [
        { provide: BudgetApiService, useValue: api },
        { provide: AuthService, useValue: { can: (operation: string) => permissions.includes(operation) } },
      ],
    });
    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    fixture = TestBed.createComponent(CompositionStructureEditorComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('budgetId', '1');
    fixture.componentRef.setInput('code', '4915757');
    fixture.componentRef.setInput('referenceBaseDate', '2017-01-01');
    changed = 0;
    component.changed.subscribe(() => changed++);
    fixture.detectChanges();
    render();
  }

  const WRITER = ['budget-engine/listar-estruturas-composicao', 'budget-engine/gravar-estrutura-composicao'];

  it('converte decimais e o grupo pelo código', () => {
    expect(editableDecimal('2.5000')).toBe('2,5');
    expect(groupAfterCode('MA', 'E9556')).toBe('EQ');
    expect(groupAfterCode('PV', '5914479')).toBe('PV');
  });

  it('sem cópia, "Editar estrutura" copia do SICRO e gravar avisa a tela', () => {
    setup([], WRITER);
    expect(text('structure-status')).toBe('Estrutura do SICRO');
    expect(text('structure-back')).toBeNull();
    const editButton = fixture.nativeElement.querySelector('[data-testid="structure-edit"]') as HTMLButtonElement;
    expect(editButton.getAttribute('title')).toBe('Editar estrutura');
    expect(editButton.querySelector('app-icon')).not.toBeNull();

    (fixture.nativeElement.querySelector('[data-testid="structure-edit"]') as HTMLButtonElement).click();
    render();
    expect(api.copyCompositionStructure).toHaveBeenCalledWith('1', '4915757', '2017-01-01');
    expect(text('structure-editor')).toContain('Servente');

    component.production = '0,4';
    component.save();
    render();
    expect(api.saveCompositionStructure.calls.mostRecent().args[1].production).toBe('0.4');
    expect(changed).toBe(1);
    expect(text('structure-editor')).toBeNull();
    expect(text('structure-status')).toContain('alterada');
  });

  it('cancelar uma cópia recém-feita a apaga; a cópia gravada fica', () => {
    setup([], WRITER);
    component.edit();
    component.close();
    expect(api.deleteCompositionStructure).toHaveBeenCalledWith(9);
    expect(changed).toBe(0);
  });

  it('com cópia, abre a do orçamento e "Voltar ao SICRO" apaga e avisa a tela', () => {
    setup([SUMMARY], WRITER);
    expect(text('structure-status')).toContain('igual ao SICRO');
    component.edit();
    render();
    expect(api.getCompositionStructure).toHaveBeenCalledWith(9);
    component.close();
    expect(api.deleteCompositionStructure).not.toHaveBeenCalled();

    component.backToSicro();
    render();
    expect(api.deleteCompositionStructure).toHaveBeenCalledWith(9);
    expect(changed).toBe(1);
    expect(text('structure-status')).toBe('Estrutura do SICRO');
  });

  it('só consulta: "Ver estrutura" sem cópia nova; finalizado não edita', () => {
    setup([], ['budget-engine/listar-estruturas-composicao']);
    expect(text('structure-edit')).toBeNull();

    TestBed.resetTestingModule();
    setup([SUMMARY], WRITER, 'FINALIZED');
    expect(text('structure-edit')).toBe('Ver estrutura');
    expect(text('structure-back')).toBeNull();
  });

  it('sem permissão de consultar, o bloco não aparece', () => {
    setup([], []);
    expect(fixture.nativeElement.querySelector('[data-testid="structure-editor-block"]')).toBeNull();
    expect(api.listCompositionStructures).not.toHaveBeenCalled();
  });
});
