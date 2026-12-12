import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CompositionPanelComponent } from './composition-panel.component';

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
    fixture.detectChanges();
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
    fixture.detectChanges();

    const header = fixture.nativeElement.querySelector('strong').textContent;
    expect(header.replace(/\s+/g, ' ').trim()).toBe('R$ 1.234,50 / cm²');
  });
});
