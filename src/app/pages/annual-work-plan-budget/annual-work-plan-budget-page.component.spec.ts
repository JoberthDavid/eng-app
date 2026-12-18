import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import {
  AnnualWorkPlanBudgetPageComponent,
  MeasurementDraft,
  fieldText,
  workQuantity,
} from './annual-work-plan-budget-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { apiBudgetFixture } from '../../core/integrations/budget/budget-api.fixtures';
import { ApiBudgetAnnualPlan } from '../../core/integrations/budget/budget-api.models';

const url = (operation: string) => integrationUrl('budget-engine', operation);

/** Orçamento 10: grupo 01 com S-01 (medido por inventário × NER) e S-02 sem grupo. */
const PATO = (): ApiBudgetAnnualPlan => ({
  budget_id: 10,
  budget_status: 'DRAFT',
  ner: '2.5',
  groups: [{ id: 5, code: '01', description: 'Roçada', position: 1 }],
  services: [
    {
      id: 100, group_id: 5, code: 'S-01', description: 'Roçada manual', unit: 'm²', quantity: '200.0000',
      compositions: [{ id: 7, composition_id: '4805751', reference_base_date: '2023-07-01', factor: '0.500000' }],
    },
    { id: 101, group_id: null, code: 'S-02', description: 'Capina', unit: 'm²', quantity: '10.0000', compositions: [] },
  ],
  plans: [
    {
      id: 1, year: 2026, start_date: '2026-01-01', end_date: '2026-12-31', mode: 'INDEPENDENT',
      source_plan_id: null, source_year: null, applied_at: null,
      services: [
        {
          service_id: 100, inherited: false, quantity_mode: 'INVENTORY_X_EFFORT', inventory_quantity: '100.0000',
          inventory_unit: 'km', effort_source: 'NER', effort_level: '2.5', effort_unit: 'roçadas/ano',
          direct_quantity: '0.0000', justification: '', work_quantity: '250.0000', service_quantity: '200.0000',
          compositions: [{ id: 7, quantity: '125.0000' }],
        },
      ],
    },
    {
      id: 2, year: 2027, start_date: '2027-01-01', end_date: '2027-12-31', mode: 'REPEAT',
      source_plan_id: 1, source_year: 2026, applied_at: null,
      services: [
        {
          service_id: 100, inherited: true, quantity_mode: 'INVENTORY_X_EFFORT', inventory_quantity: '100.0000',
          inventory_unit: 'km', effort_source: 'NER', effort_level: '2.5', effort_unit: 'roçadas/ano',
          direct_quantity: '0.0000', justification: '', work_quantity: '250.0000', service_quantity: '200.0000',
          compositions: [{ id: 7, quantity: '125.0000' }],
        },
      ],
    },
  ],
  issues: [],
});

describe('AnnualWorkPlanBudgetPageComponent', () => {
  let fixture: ComponentFixture<AnnualWorkPlanBudgetPageComponent>;
  let component: AnnualWorkPlanBudgetPageComponent;
  let http: HttpTestingController;
  let confirm: jasmine.Spy;

  const element = <T extends HTMLElement>(selector: string): T => fixture.nativeElement.querySelector(selector);
  const render = () => {
    tick();
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  };

  const WRITER = [
    'budget-engine/consultar-pato',
    'budget-engine/gravar-medicoes-plano-anual',
    'budget-engine/aplicar-plano-anual',
  ];

  function setup(permissions: string[], data = PATO()): void {
    TestBed.configureTestingModule({
      imports: [AnnualWorkPlanBudgetPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ budgetId: '10' }) } } },
      ],
    });
    TestBed.inject(AuthService).user.set({
      id: '1', email: 'orc@example.com', is_active: true, is_superuser: false, permissions,
    } as never);
    confirm = spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AnnualWorkPlanBudgetPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne((r) => r.url === url('consultar-pato') && r.params.get('budget_id') === '10').flush(data);
    http
      .expectOne((r) => r.url === url('consultar-orcamento'))
      .flush(apiBudgetFixture({ service_groups: data.groups }));
  }

  afterEach(() => http.verify());

  it('calcula inventário × esforço (digitado ou NER) e a quantidade direta', () => {
    const draft: MeasurementDraft = {
      measured: true, quantity_mode: 'INVENTORY_X_EFFORT', inventory_quantity: '294,4', inventory_unit: 'km',
      effort_source: 'MANUAL', effort_level: '0,01', effort_unit: '', direct_quantity: '', justification: '',
    };
    expect(workQuantity(draft, null)).toBe(2.944);
    expect(workQuantity({ ...draft, effort_source: 'NER' }, '2')).toBe(588.8);
    expect(workQuantity({ ...draft, effort_source: 'NER' }, null)).toBe(0);
    expect(workQuantity({ ...draft, quantity_mode: 'DIRECT', direct_quantity: '12,5' }, null)).toBe(12.5);
    expect(workQuantity({ ...draft, inventory_quantity: 'x' }, null)).toBeNull();
    expect(fieldText('294.4000', 4)).toBe('294,4');
    expect(fieldText('0.0000', 4)).toBe('');
  });

  it('mostra os planos, os grupos do orçamento e as quantidades calculadas', fakeAsync(() => {
    setup(WRITER);
    render();
    expect(component.selectedPlanId).toBe(2);  // o último plano
    render();  // [disabled] do ngModel entra no ciclo seguinte
    expect(element('[data-testid="repeating"]').textContent).toContain('2026');
    expect(element<HTMLInputElement>('[data-testid="measured-S-01"]').disabled).toBeTrue();

    element<HTMLButtonElement>('[data-testid="plan-tab-2026"]').click();
    render();
    expect(element('[data-testid="group-01"]').textContent).toContain('1 de 1 serviço(s) medidos');
    expect(element('[data-testid="group-none"]').textContent).toContain('Capina');
    expect(element('[data-testid="quantity-S-01"]').textContent).toContain('250');
    expect(element('[data-testid="ner-S-01"]').textContent).toContain('2,5');
    expect(element('[data-testid="plan-composition-7"]').textContent).toContain('125');
    expect(element('[data-testid="pato-ner"]').textContent).toContain('2,5');
  }));

  it('grava as medições alteradas: inclui, troca para direta e retira', fakeAsync(() => {
    setup(WRITER);
    render();
    component.selectPlan(1);
    render();
    const s2 = component.draft(101);
    s2.measured = true;
    s2.quantity_mode = 'DIRECT';
    s2.direct_quantity = '12,5';
    component.touch();
    render();
    expect(element('[data-testid="quantity-S-02"]').textContent).toContain('12,5');

    element<HTMLButtonElement>('[data-testid="save-measurements"]').click();
    const request = http.expectOne(url('gravar-medicoes-plano-anual'));
    expect(request.request.body.plan_id).toBe(1);
    expect(request.request.body.services).toEqual([
      jasmine.objectContaining({ service_id: 100, effort_source: 'NER', effort_level: '0', inventory_quantity: '100' }),
      jasmine.objectContaining({ service_id: 101, quantity_mode: 'DIRECT', direct_quantity: '12.5' }),
    ]);
    request.flush(PATO());
    render();
    expect(component.dirty).toBeFalse();
    expect(element('[data-testid="pato-message"]').textContent).toContain('2026');

    component.draft(100).measured = false;
    component.touch();
    component.saveMeasurements();
    const remove = http.expectOne(url('gravar-medicoes-plano-anual'));
    expect(remove.request.body.services).toEqual([{ service_id: 100, remove: true }]);
    remove.flush(PATO());
  }));

  it('cria plano repetindo outro e atualiza o orçamento com o plano', fakeAsync(() => {
    setup(WRITER);
    render();
    component.openPlanForm();
    expect(component.planForm.year).toBe('2028');
    component.planForm.mode = 'REPEAT';
    component.planForm.source = '1';
    component.createPlan();
    const create = http.expectOne(url('criar-plano-anual'));
    expect(create.request.body).toEqual({ budget_id: 10, year: 2028, mode: 'REPEAT', source_plan_id: 1 });
    create.flush(PATO());
    render();

    component.selectPlan(1);
    element<HTMLButtonElement>('[data-testid="apply-plan"]').click();
    expect(confirm).toHaveBeenCalled();
    const apply = http.expectOne(url('aplicar-plano-anual'));
    expect(apply.request.body).toEqual({ plan_id: 1 });
    apply.flush({ ...PATO(), applied: { plan_id: 1, updated: [100], skipped: [{ service_id: 101, reason: 'ZERO_QUANTITY' }] } });
    http.expectOne((r) => r.url === url('consultar-orcamento')).flush(apiBudgetFixture());
    render();
    expect(element('[data-testid="pato-message"]').textContent).toContain('1 serviço(s)');
    expect(element('[data-testid="pato-message"]').textContent).toContain('quantidade zero');
  }));

  it('inclui grupo e serviço pela estrutura do orçamento e relê o PATO', fakeAsync(() => {
    setup(WRITER);
    render();
    component.openGroupForm();
    component.groupForm = { code: '02', description: 'Drenagem', position: '2' };
    component.createGroup();
    http.expectOne(url('criar-grupo-servicos')).flush({ id: 6, code: '02', description: 'Drenagem', position: 2 });
    http.expectOne((r) => r.url === url('consultar-pato')).flush(PATO());

    component.openServiceForm(6);
    component.serviceForm = { ...component.serviceForm, code: 'S-03', description: 'Limpeza', unit: 'm' };
    component.createService();
    const create = http.expectOne(url('criar-servico'));
    expect(create.request.body).toEqual({
      budget_id: 10, code: 'S-03', description: 'Limpeza', unit: 'm', quantity: '0', group_id: 6,
    });
    create.flush({ id: 102, label: 3, code: 'S-03', description: 'Limpeza', unit: 'm', quantity: '0', group_id: 6, compositions: [] });
    http.expectOne((r) => r.url === url('consultar-pato')).flush(PATO());
    render();
    expect(component.showServiceForm).toBeFalse();
    expect(element('[data-testid="pato-message"]').textContent).toContain('S-03');
  }));

  it('mostra o relatório do plano escolhido', fakeAsync(() => {
    setup(WRITER);
    render();
    component.selectPlan(1);
    element<HTMLButtonElement>('[data-testid="load-report"]').click();
    http.expectOne((r) => r.url === url('relatorio-pato')).flush({
      budget_id: 10, calculated: true, total_cost: '1268.00', total_price: '1500.00', issues: [],
      plans: [{
        plan_id: 1, year: 2026, start_date: '2026-01-01', end_date: '2026-12-31', mode: 'INDEPENDENT',
        measured_services: 1, unmeasured_services: 1, total_cost: '634.00', total_price: '750.00',
        groups: [{
          group_id: 5, code: '01', description: 'Roçada', total_cost: '634.00', total_price: '750.00',
          services: [{
            service_id: 100, code: 'S-01', description: 'Roçada manual', unit: 'm²', work_quantity: '250.0000',
            total_cost: '634.00', total_price: '750.00',
            compositions: [{ id: 7, composition_id: '4805751', factor: '0.5', quantity: '125.0000', unit_cost: '5.07', unit_price: '6.00', total_cost: '634.00', total_price: '750.00' }],
          }],
        }],
      }],
    });
    render();
    expect(element('[data-testid="report-service-S-01"]').textContent).toContain('634,00');
    expect(element('[data-testid="report-total-price"]').textContent).toContain('750,00');
    expect(element('[data-testid="pato-report"]').textContent).toContain('1 serviço(s) sem medição');
  }));

  it('o Revisor só consulta', fakeAsync(() => {
    setup(['budget-engine/consultar-pato']);
    render();
    component.selectPlan(1);
    render();
    expect(element('[data-testid="read-only-profile"]')).not.toBeNull();
    expect(element('[data-testid="new-plan"]')).toBeNull();
    expect(element('[data-testid="save-measurements"]')).toBeNull();
    expect(element('[data-testid="apply-plan"]')).toBeNull();
    expect(element('[data-testid="move-S-01"]')).toBeNull();
    expect(element<HTMLInputElement>('[data-testid="measured-S-01"]').disabled).toBeTrue();
    expect(element('[data-testid="load-report"]')).not.toBeNull();
  }));
});
