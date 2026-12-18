import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CompositionPanelComponent } from './composition-panel.component';
import { detectOnPush } from '../../core/view/detect-on-push.testing';

describe('CompositionPanelComponent', () => {
  let component: CompositionPanelComponent;
  let fixture: ComponentFixture<CompositionPanelComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CompositionPanelComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CompositionPanelComponent);
    component = fixture.componentInstance;
    detectOnPush(fixture);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('mostra o custo unitário no formato brasileiro', () => {
    component.composition = {
      code: '1416201',
      description: 'Corte de barras',
      referenceDate: '2023-07-01'
    } as never;
    component.compositionCatalog = { unit: 'cm²' } as never;
    component.calculation = {
      composition_id: '1416201',
      reference_base_date: '2023-07-01',
      unit_cost: '1234.5',
      costs: {},
      detail: {
        equipment: [],
        labor: [],
        materials: [],
        composition_references: []
      }
    } as never;
    detectOnPush(fixture);

    const header = fixture.nativeElement.querySelector('strong').textContent;
    expect(header.replace(/\s+/g, ' ').trim()).toBe('R$ 1.234,50 / cm²');
  });

  function calculation(referenceBaseDate: string) {
    return {
      composition_id: '0307731',
      reference_base_date: referenceBaseDate,
      unit_cost: '80',
      costs: {},
      detail: {
        equipment: [],
        labor: [],
        materials: [],
        composition_references: [
          { code: '5914655', description: 'Tempo fixo', group: 'TF', quantity: '1', unit_cost: '1', total_cost: '1' },
          { code: '5914655', description: 'Tempo fixo', group: 'TF', quantity: '2', unit_cost: '1', total_cost: '2' }
        ]
      }
    } as never;
  }

  it('mostra a data-base dos preços do orçamento, não a da estrutura', () => {
    component.composition = { code: '0307731', description: 'Apoio', referenceDate: '2023-07-01' } as never;
    component.monetaryBaseDate = '2017-01-01';
    component.calculation = calculation('2023-07-01');
    detectOnPush(fixture);

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[data-testid="monetary-base-date"]')?.textContent?.trim())
      .toBe(component.formatMonthYear('2017-01-01'));
    expect(component.formatMonthYear('2017-01-01')).not.toBe(component.formatMonthYear('2023-07-01'));
  });

  it('mostra o custo do FIT só quando ele entrou no cálculo', () => {
    component.composition = { code: '0307731', description: 'Apoio', referenceDate: '2023-07-01' } as never;
    component.calculation = calculation('2023-07-01');
    detectOnPush(fixture);
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[data-testid="fit-cost"]')).toBeNull();

    component.calculation = {
      ...(calculation('2023-07-01') as object),
      costs: { fit_percentage: '0.0193', fit_cost: '0.7720' },
    } as never;
    detectOnPush(fixture);
    const fit = element.querySelector('[data-testid="fit-cost"]')?.textContent?.replace(/\s+/g, ' ').trim();
    expect(fit).toBe('Custo do FIT (1,93%): R$ 0,7720');
  });

  it('usa a descrição do pricebook quando a composição só tem o código', () => {
    component.composition = { code: '0307731', description: '0307731', referenceDate: '2023-07-01' } as never;
    component.compositionCatalog = { description: 'Aparelho de apoio de neoprene fretado', unit: 'dm³' } as never;
    detectOnPush(fixture);

    expect(component.title).toBe('0307731 - Aparelho de apoio de neoprene fretado');

    component.compositionCatalog = null;
    expect(component.title).toBe('0307731');
  });
});
