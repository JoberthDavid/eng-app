import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import {
  MeasurementDraft,
  WorkPlansPageComponent,
  fieldText,
  workQuantity,
  effortUnitFor,
} from './work-plans-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { apiBudgetFixture } from '../../core/integrations/budget/budget-api.fixtures';
import {
  ApiBudgetWorkPlans,
  ApiWorkPlanDetail,
  ApiWorkPlanMeasurement,
  ApiWorkPlanStructure,
  ApiWorkPlanSummary,
} from '../../core/integrations/budget/budget-api.models';

const url = (operation: string) => integrationUrl('budget-engine', operation);

/** Orçamento 10: grupo 01 com S-01 (medido por inventário × NER) e S-02 sem grupo. */
const STRUCTURE = (): ApiWorkPlanStructure => ({
  budget_id: 10,
  budget_status: 'DRAFT',
  quantity_source: 'WORK_PLANS',
  ner: '2.5',
  groups: [{ id: 5, code: '01', description: 'Roçada', position: 1 }],
  services: [
    {
      id: 100, group_id: 5, code: 'S-01', description: 'Roçada manual', unit: 'm²', quantity: '500.0000',
      compositions: [{ id: 7, composition_id: '4805751', reference_base_date: '2023-07-01', factor: '0.500000' }],
    },
    { id: 101, group_id: null, code: 'S-02', description: 'Capina', unit: 'm²', quantity: '0.0000', compositions: [] },
  ],
});

const SUMMARY = (id: number): ApiWorkPlanSummary =>
  id === 1
    ? {
        id: 1, name: '2026', start_date: '2026-01-01', end_date: '2026-12-31', mode: 'INDEPENDENT',
        source_plan_id: null, source_plan_name: null, measured_services: 1, has_schedule: true,
      }
    : {
        id: 2, name: '2027', start_date: '2027-01-01', end_date: '2027-12-31', mode: 'REPEAT',
        source_plan_id: 1, source_plan_name: '2026', measured_services: 1, has_schedule: false,
      };

const MEASUREMENT = (inherited: boolean): ApiWorkPlanMeasurement => ({
  service_id: 100, inherited, quantity_mode: 'INVENTORY_X_EFFORT', inventory_quantity: '100.0000',
  inventory_unit: 'km', effort_source: 'NER', effort_level: '2.5', effort_unit: 'roçadas/ano',
  direct_quantity: '0.0000', justification: '', quantity: '250.0000',
  compositions: [{ id: 7, quantity: '125.0000' }],
});

const LIST = (): ApiBudgetWorkPlans => ({ ...STRUCTURE(), plans: [SUMMARY(1), SUMMARY(2)] });

const DETAIL = (id: number, extra: Partial<ApiWorkPlanDetail> = {}): ApiWorkPlanDetail => ({
  ...STRUCTURE(),
  plan: { ...SUMMARY(id), measurements: [MEASUREMENT(id === 2)] },
  issues: [],
  ...extra,
});

describe('WorkPlansPageComponent', () => {
  let fixture: ComponentFixture<WorkPlansPageComponent>;
  let component: WorkPlansPageComponent;
  let http: HttpTestingController;
  let confirm: jasmine.Spy;

  const element = <T extends HTMLElement>(selector: string): T => fixture.nativeElement.querySelector(selector);
  const render = () => {
    tick();
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  };
  const flushDetail = (id: number, body = DETAIL(id)) =>
    http.expectOne((r) => r.url === url('consultar-plano-trabalho') && r.params.get('plan_id') === String(id)).flush(body);
  const flushList = (body = LIST()) =>
    http.expectOne((r) => r.url === url('listar-planos-trabalho') && r.params.get('budget_id') === '10').flush(body);

  const WRITER = [
    'budget-engine/listar-planos-trabalho',
    'budget-engine/gravar-medicoes-plano-trabalho',
  ];

  function setup(
    permissions: string[],
    data = LIST(),
    query: Record<string, string> = {},
    budget: Record<string, unknown> = {},
  ): void {
    TestBed.configureTestingModule({
      imports: [WorkPlansPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ budgetId: '10' }), queryParamMap: convertToParamMap(query) },
          },
        },
      ],
    });
    TestBed.inject(AuthService).user.set({
      id: '1', email: 'orc@example.com', is_active: true, is_superuser: false, permissions,
    } as never);
    confirm = spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(WorkPlansPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    flushList(data);
    http
      .expectOne((r) => r.url === url('consultar-orcamento'))
      .flush(apiBudgetFixture({ service_groups: data.groups, ...budget }));
  }

  afterEach(() => http?.verify());

  it('calcula inventário × esforço (digitado ou NER) e a quantidade direta', () => {
    const draft: MeasurementDraft = {
      measured: true, quantity_mode: 'INVENTORY_X_EFFORT', inventory_quantity: '294,4', inventory_unit: 'km',
      effort_source: 'MANUAL', effort_level: '0,01', effort_unit: '', direct_quantity: '', justification: '', composition_justifications: {},
    };
    expect(workQuantity(draft, null)).toBe(2.944);
    expect(workQuantity({ ...draft, effort_source: 'NER' }, '2')).toBe(588.8);
    expect(workQuantity({ ...draft, effort_source: 'NER' }, null)).toBe(0);
    expect(workQuantity({ ...draft, quantity_mode: 'DIRECT', direct_quantity: '12,5' }, null)).toBe(12.5);
    expect(workQuantity({ ...draft, inventory_quantity: 'x' }, null)).toBeNull();
    expect(fieldText('294.4000', 4)).toBe('294,4');
    expect(fieldText('0.0000', 4)).toBe('');
  });

  it('a unidade do esforço é a do serviço por unidade do inventário', () => {
    expect(effortUnitFor('m³', { inventory_unit: 'km' })).toBe('m³/km');
    expect(effortUnitFor('m²', { inventory_unit: ' m² ' })).toBe('m²/m²');
    expect(effortUnitFor('m', { inventory_unit: '' })).toBe('m/?'); // sem padrão: a unidade é obrigatória
  });

  it('mostra os planos, os grupos do orçamento e as quantidades calculadas', fakeAsync(() => {
    setup(WRITER);
    flushDetail(2);
    render();
    expect(component.selectedPlanId).toBe(2); // o último plano
    render(); // [disabled] do ngModel entra no ciclo seguinte
    expect(element('[data-testid="quantity-source-plans"]')).not.toBeNull();
    // FIT é a terceira coluna; não há mais a coluna "Especificar".
    const headers = Array.from(
      fixture.nativeElement.querySelector('.plan-table tr.column-header').querySelectorAll('th') as NodeListOf<HTMLElement>,
    ).map((cell) => cell.textContent?.trim());
    expect(headers.slice(0, 4)).toEqual(['Inventário', 'NER', 'FIT', 'Serviço']);
    // Inventário e nível de esforço com a unidade, em duas linhas.
    const twoLines = fixture.nativeElement.querySelector('.plan-table tr.column-header').querySelectorAll('th.two-lines span');
    // O cabeçalho se repete em cada serviço, em qualquer grupo.
    const services = fixture.nativeElement.querySelectorAll('tr[data-testid^="plan-service-"]').length;
    expect(fixture.nativeElement.querySelectorAll('tr.column-header').length).toBe(services);
    for (const header of Array.from(fixture.nativeElement.querySelectorAll('tr.column-header') as NodeListOf<HTMLElement>)) {
      expect(header.nextElementSibling?.getAttribute('data-testid')).toMatch(/^plan-service-/);
    }
    expect(Array.from(twoLines as NodeListOf<HTMLElement>).map((span) => span.textContent)).toEqual([
      'Inventário', '/ un.', 'Nível esforço', '/ un.',
    ]);
    expect(headers.slice(6, 9)).toEqual(['Proporção', 'Quantidade', 'Unidade']);
    expect(headers).not.toContain('Esforço');
    const ner = element<HTMLInputElement>('[data-testid="source-S-01"]');
    expect(ner.type).toBe('checkbox');
    expect(ner.checked).toBeTrue();
    expect(headers).not.toContain('Especificar');
    expect(headers).not.toContain('Método');
    // Justificativa fica na coluna das ações (ícone), sem coluna própria.
    expect(headers).not.toContain('Justificativa');
    // "Estrutura" virou "Grupo" (o seletor) e a coluna dos ícones, sem título visível.
    expect(headers.at(-2)).toBe('Grupo');
    const actionsHeader = fixture.nativeElement.querySelector('.plan-table th.col-actions') as HTMLElement;
    expect(actionsHeader.textContent?.trim()).toBe('');
    expect(actionsHeader.getAttribute('aria-label')).toBe('Ações'); // leitores de tela ainda ouvem
    expect(headers).not.toContain('Estrutura');
    const actions = element('[data-testid="plan-composition-7"]').querySelector('td:last-child') as HTMLElement;
    expect(actions.querySelector('[data-testid="composition-justification-7"]')).not.toBeNull();
    // A justificativa do serviço e a da composição ficam na mesma coluna e na mesma posição.
    const serviceActions = element('[data-testid="plan-service-S-01"]').querySelector('td:last-child') as HTMLElement;
    expect(serviceActions.querySelector('button')?.getAttribute('data-testid')).toBe('justification-S-01');
    expect(actions.querySelector('button')?.getAttribute('data-testid')).toBe('composition-justification-7');
    expect(element('[data-testid="repeating"]').textContent).toContain('2026');
    // Sem a caixa "Especificar": a linha fica sempre aberta (aqui, herdada e só leitura).
    expect(element('[data-testid="measured-S-01"]')).toBeNull();
    expect(element('[data-testid="inventory-S-01"]').tagName).not.toBe('INPUT');
    expect(element('[data-testid="plan-service-S-01"]').textContent).toContain('herdada');

    element<HTMLButtonElement>('[data-testid="plan-tab-2026"]').click();
    flushDetail(1);
    render();
    expect(element('[data-testid="group-01"]').textContent).toContain('1 de 1 serviço(s) especificados');
    expect(element('[data-testid="group-none"]').textContent).toContain('Capina');
    expect(element('[data-testid="quantity-S-01"]').textContent).toContain('250,000');
    expect(element('[data-testid="ner-S-01"]').textContent).toContain('2,5');
    expect(element('[data-testid="plan-composition-7"]').textContent).toContain('125');
    expect(element('[data-testid="plans-ner"]').textContent).toContain('2,5');
    expect(element<HTMLAnchorElement>('[data-testid="plan-schedule-link"]').getAttribute('href')).toBe(
      '/orcamentos/10/planos-trabalho/1/cronograma',
    );
  }));

  it('liga o código da composição ao detalhamento e grava justificativas pelo diálogo', fakeAsync(() => {
    setup(WRITER, LIST(), { plano: '1' });
    flushDetail(1);
    render();
    const link = element<HTMLAnchorElement>('[data-testid="composition-link-7"]');
    expect(link.getAttribute('href')).toBe('/orcamentos/10/composicoes/4805751?servico=100');
    expect(link.textContent?.trim()).toBe('4805751');

    // Serviço: o ícone abre o diálogo; "Aplicar" leva o texto ao rascunho.
    element<HTMLButtonElement>('[data-testid="justification-S-01"]').click();
    render();
    expect(component.justificationTarget?.compositionId).toBeNull();
    component.justificationText = '  Trecho com tráfego intenso ';
    component.applyJustification();
    render();
    expect(component.draft(100).justification).toBe('Trecho com tráfego intenso');
    expect(component.justificationTarget).toBeNull();

    // Composição: mesmo diálogo, texto por composição.
    element<HTMLButtonElement>('[data-testid="composition-justification-7"]').click();
    render();
    expect(component.justificationTarget?.compositionId).toBe(7);
    component.justificationText = 'Proporção conforme levantamento';
    component.applyJustification();
    render();
    expect(component.dirty).toBeTrue();
    expect(element('[data-testid="composition-justification-7"]').getAttribute('title')).toBe('Proporção conforme levantamento');

    element<HTMLButtonElement>('[data-testid="save-measurements"]').click();
    const request = http.expectOne(url('gravar-medicoes-plano-trabalho'));
    expect(request.request.body.services).toContain(
      jasmine.objectContaining({
        service_id: 100,
        justification: 'Trecho com tráfego intenso',
        composition_justifications: { '7': 'Proporção conforme levantamento' },
      }),
    );
  }));

  it('ações da tabela são ícones com nome acessível', fakeAsync(() => {
    setup(WRITER, LIST(), { plano: '1' });
    flushDetail(1);
    render();
    for (const id of ['new-group', 'new-service', 'edit-service-S-01', 'delete-service-S-01', 'add-composition-S-01']) {
      const button = element<HTMLButtonElement>(`[data-testid="${id}"]`);
      if (!button) {
        continue;
      }
      expect(button.querySelector('app-icon')).withContext(id).not.toBeNull();
      expect(button.textContent?.trim()).withContext(id).toBe('');
      expect(button.getAttribute('aria-label')).withContext(id).toBeTruthy();
    }
  }));

  it('abre o plano da URL (?plano=)', fakeAsync(() => {
    setup(WRITER, LIST(), { plano: '1' });
    flushDetail(1);
    render();
    expect(component.selectedPlanId).toBe(1);
  }));

  it('a unidade do inventário é obrigatória, sem padrão', () => {
    const draft: MeasurementDraft = {
      measured: true, quantity_mode: 'INVENTORY_X_EFFORT', inventory_quantity: '10', inventory_unit: '',
      effort_source: 'MANUAL', effort_level: '2', effort_unit: '', direct_quantity: '', justification: '', composition_justifications: {},
    };
    const component = Object.create(WorkPlansPageComponent.prototype) as WorkPlansPageComponent;
    expect(component.missingInventoryUnit(draft)).toBeTrue();
    expect(component.rowInvalid(draft)).toBeTrue();
    expect(component.rowInvalid({ ...draft, inventory_unit: 'km' })).toBeFalse();
    expect(component.rowInvalid({ ...draft, quantity_mode: 'DIRECT', direct_quantity: '5' })).toBeFalse();
  });

  it('inventário e esforço só se editam depois de "Editar serviço"', fakeAsync(() => {
    setup(WRITER, LIST(), { plano: '1' });
    flushDetail(1);
    render();
    tick();
    render();
    const inventory = (): HTMLInputElement => element<HTMLInputElement>('[data-testid="inventory-S-02"]');
    expect(component.draft(101).quantity_mode).toBe('INVENTORY_X_EFFORT');
    // Fora da edição, texto com 3 casas (como a coluna Unidade), sem caixa.
    expect(inventory().tagName).toBe('SPAN');
    expect(component.fieldNumber('294,4')).toBe('294,400');
    expect(component.fieldNumber('')).toBe('—');

    element<HTMLButtonElement>('[data-testid="edit-service-S-02"]').click();
    render();
    tick();
    render();
    expect(inventory().tagName).toBe('INPUT');
    expect(inventory().disabled).toBeFalse();
    expect(element('[data-testid="inventory-S-01"]').tagName).not.toBe('INPUT'); // só o serviço em edição
  }));

  it('grava as medições alteradas: inclui, troca para direta e retira', fakeAsync(() => {
    setup(WRITER, LIST(), { plano: '1' });
    flushDetail(1);
    render();
    const s2 = component.draft(101);
    // Inventário desmarcado = quantidade direta.
    render();
    render();
    const inventory = element<HTMLInputElement>('[data-testid="mode-S-02"]');
    expect(inventory.type).toBe('checkbox');
    expect(inventory.checked).toBeTrue();
    inventory.click();
    render();
    expect(s2.quantity_mode).toBe('DIRECT');
    tick();
    render();
    // A quantidade direta é a própria coluna Quantidade, travada até "Editar serviço".
    const direct = (): HTMLInputElement =>
      element('[data-testid="quantity-S-02"]').querySelector('[data-testid="direct-S-02"]') as HTMLInputElement;
    expect(direct()).not.toBeNull();
    expect(direct().disabled).toBeTrue();
    element<HTMLButtonElement>('[data-testid="edit-service-S-02"]').click();
    render();
    tick();
    render();
    expect(direct().disabled).toBeFalse();
    direct().value = '12,5';
    direct().dispatchEvent(new Event('input'));
    render();
    expect(s2.direct_quantity).toBe('12,5');

    element<HTMLButtonElement>('[data-testid="save-measurements"]').click();
    const request = http.expectOne(url('gravar-medicoes-plano-trabalho'));
    expect(request.request.body.plan_id).toBe(1);
    expect(request.request.body.services).toEqual([
      jasmine.objectContaining({
        service_id: 100, effort_source: 'NER', effort_level: '0', inventory_quantity: '100',
        inventory_unit: 'km', effort_unit: 'm²/km',
      }),
      jasmine.objectContaining({ service_id: 101, quantity_mode: 'DIRECT', direct_quantity: '12.5' }),
    ]);
    request.flush(DETAIL(1, { budget_quantities_changed: [101] }));
    // A soma do orçamento mudou: relê o orçamento (cache da tela do orçamento) e a lista.
    http.expectOne((r) => r.url === url('consultar-orcamento')).flush(apiBudgetFixture());
    flushList();
    render();
    expect(component.dirty).toBeFalse();
    expect(element('[data-testid="plans-message"]').textContent).toContain('2026');

    // Retirar: apagar as quantidades da linha.
    Object.assign(component.draft(100), { inventory_quantity: '', direct_quantity: '', effort_level: '' });
    component.touch();
    component.saveMeasurements();
    const remove = http.expectOne(url('gravar-medicoes-plano-trabalho'));
    expect(remove.request.body.services).toEqual([{ service_id: 100, remove: true }]);
    remove.flush(DETAIL(1));
    flushList();
  }));

  it('cria plano com nome e período, repetindo outro', fakeAsync(() => {
    setup(WRITER);
    flushDetail(2);
    render();
    component.openPlanForm();
    expect(component.planForm).toEqual(
      jasmine.objectContaining({ name: '2028', start: '2028-01-01', end: '2028-12-31' }),
    );
    component.planForm.end = '2027-12-31';
    expect(component.planInvalid(component.planForm)).toBeTrue();
    component.planForm.end = '2028-12-31';
    component.planForm.mode = 'REPEAT';
    component.planForm.source = '1';
    component.createPlan();
    const create = http.expectOne(url('criar-plano-trabalho'));
    expect(create.request.body).toEqual({
      budget_id: 10, name: '2028', start_date: '2028-01-01', end_date: '2028-12-31', mode: 'REPEAT', source_plan_id: 1,
    });
    const created = { ...SUMMARY(2), id: 3, name: '2028' };
    create.flush({ ...DETAIL(2), plan: { ...created, measurements: [] } });
    flushList({ ...LIST(), plans: [SUMMARY(1), SUMMARY(2), created] });
    render();
    expect(component.selectedPlanId).toBe(3);
    expect(component.showPlanForm).toBeFalse();
  }));

  it('mostra a descrição, o custo unitário e o custo total de cada composição medida', fakeAsync(() => {
    setup([...WRITER, 'budget-engine/calcular-plano-trabalho', 'pricebook-engine/buscar-itens'], LIST(), { plano: '1' });
    http
      .expectOne((r) => r.url === integrationUrl('pricebook-engine', 'buscar-itens') && r.params.get('code__in') === '4805751')
      .flush({
        count: 1,
        results: [{
          code: '4805751',
          descriptions: [{ description: 'Roçada manual de faixa de domínio', group: 'CO', unit: 'm²', source_files: ['2023-07-01'] }],
        }],
      });
    flushDetail(1);
    http.expectOne((r) => r.url === url('calcular-plano-trabalho') && r.params.get('plan_id') === '1').flush({
      calculation_id: 'c1',
      budget: {
        total_cost: '634.00',
        total_price: '750.00',
        services: [{
          id: '100', code: 'S-01', unit_cost: '2.54', total_cost: '634.00', unit_price: '3.00', total_price: '750.00',
          compositions: [{
            composition_id: '4805751', reference_base_date: '2023-07-01', factor: '0.5',
            unit_cost: '5.07', total_cost: '634.00', unit_price: '6.00', total_price: '750.00',
          }],
        }],
      },
      issues: [],
    });
    render();
    expect(element('[data-testid="composition-label-7"]').textContent).toContain(
      '4805751 — Roçada manual de faixa de domínio',
    );
    expect(element('[data-testid="composition-unit-price-7"]').textContent).toContain('5,07');
    // Proporção (o fator, com 10 casas) e unidade em colunas próprias (sem unidade gravada: "—").
    expect(element('[data-testid="composition-factor-7"]').textContent?.trim()).toBe('0,5000000000');
    expect(element('[data-testid="composition-unit-7"]').textContent?.trim()).toBe('—');
    expect(element('[data-testid="unit-S-01"]').textContent?.trim()).toBe('m²');
    expect(element('[data-testid="composition-total-7"]').textContent).toContain('633,75'); // 125 × 5,07
    expect(element('[data-testid="unit-price-S-01"]').textContent).toContain('2,5'); // 0,5 × 5,07
    expect(element('[data-testid="total-price-S-01"]').textContent).toContain('633,75');
    expect(element('[data-testid="plan-costs"]')).toBeNull(); // sem quadro de custos
    expect(element('[data-testid="calculate-plan"]')).toBeNull(); // nem o botão "Custos do plano"

    // A prévia das medições muda o total, não o custo unitário.
    component.draft(100).inventory_quantity = '200';
    component.touch();
    render();
    expect(element('[data-testid="composition-unit-price-7"]').textContent).toContain('5,07');
    expect(element('[data-testid="composition-total-7"]').textContent).toContain('1.267,50'); // 250 × 5,07

    // Cabeçalho: FIT na terceira coluna (com o plano somando), custos no lugar dos preços.
    const headers = Array.from(fixture.nativeElement.querySelector('.plan-table tr.column-header').querySelectorAll('th')).map(
      (th) => ((th as HTMLElement).textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
    if (component.summing) {
      expect(headers.slice(0, 3)).toEqual(['Inventário', 'NER', 'FIT']);
    }
    expect(headers).toContain('Custo unitário');
    expect(headers).toContain('Custo total');
    expect(headers).not.toContain('Preço unitário');
  }));

  it('exclui o plano e relê a lista', fakeAsync(() => {
    setup(WRITER, LIST(), { plano: '1' });
    flushDetail(1);
    render();
    component.deletePlan();
    expect(confirm).toHaveBeenCalled();
    http
      .expectOne((r) => r.url === url('excluir-plano-trabalho') && r.params.get('plan_id') === '1')
      .flush({ ...STRUCTURE(), plans: [SUMMARY(2)], budget_quantities_changed: [] });
    flushDetail(2);
    render();
    expect(component.selectedPlanId).toBe(2);
    expect(element('[data-testid="plans-message"]').textContent).toContain('excluído');
  }));

  it('calcular e gravar e descartar ficam junto de novo grupo e novo serviço', fakeAsync(() => {
    setup(WRITER, LIST(), { plano: '1' });
    flushDetail(1);
    render();
    const actions = element('[data-testid="new-service"]').parentElement as HTMLElement;
    expect(Array.from(actions.querySelectorAll('button')).map((button) => button.getAttribute('data-testid'))).toEqual([
      'new-group',
      'new-service',
      'discard-measurements',
      'save-measurements',
    ]);
  }));

  it('novo, editar e excluir plano ficam juntos; os campos só se editam pelo ícone de editar', fakeAsync(() => {
    setup(WRITER, LIST(), { plano: '1' });
    flushDetail(1);
    render();
    tick(); // o [disabled] com ngModel se aplica no ciclo seguinte
    render();

    const actions = element('[data-testid="new-plan"]').parentElement as HTMLElement;
    expect(Array.from(actions.querySelectorAll('button')).map((button) => button.getAttribute('data-testid'))).toEqual([
      'new-plan',
      'edit-plan',
      'delete-plan',
    ]);
    const name = element<HTMLInputElement>('[data-testid="plan-name"]');
    expect(name.disabled).toBeTrue();
    expect(element('[data-testid="save-plan-settings"]')).toBeNull();

    element<HTMLButtonElement>('[data-testid="edit-plan"]').click();
    render();
    tick();
    render();
    expect(element<HTMLInputElement>('[data-testid="plan-name"]').disabled).toBeFalse();
    expect(element('[data-testid="save-plan-settings"]')).not.toBeNull();

    const original = component.planSettings.name;
    component.planSettings.name = 'Outro nome';
    element<HTMLButtonElement>('[data-testid="cancel-plan-settings"]').click();
    render();
    expect(component.planSettings.name).toBe(original);
    expect(component.editingPlan).toBeFalse();
    expect(element('[data-testid="save-plan-settings"]')).toBeNull();
  }));

  it('inclui grupo e serviço pela estrutura do orçamento e relê os planos', fakeAsync(() => {
    setup(WRITER, LIST(), { plano: '1' });
    flushDetail(1);
    render();
    component.openGroupForm();
    component.groupForm = { code: '02', description: 'Drenagem', position: '2' };
    component.createGroup();
    http.expectOne(url('criar-grupo-servicos')).flush({ id: 6, code: '02', description: 'Drenagem', position: 2 });
    flushList();
    flushDetail(1);

    component.openServiceForm(6);
    component.serviceForm = { ...component.serviceForm, code: 'S-03', description: 'Limpeza', unit: 'm' };
    component.createService();
    const create = http.expectOne(url('criar-servico'));
    expect(create.request.body).toEqual({
      budget_id: 10, code: 'S-03', description: 'Limpeza', unit: 'm', quantity: '0', group_id: 6,
    });
    create.flush({ id: 102, label: 3, code: 'S-03', description: 'Limpeza', unit: 'm', quantity: '0', group_id: 6, compositions: [] });
    flushList();
    flushDetail(1);
    render();
    expect(component.showServiceForm).toBeFalse();
    expect(element('[data-testid="plans-message"]').textContent).toContain('S-03');
  }));

  /** Orçamento com a composição 7 do S-01 (para editar e remover pelo plano). */
  const BUDGET_WITH_COMPOSITION = {
    bdis: [{ id: 3, bdi_id: 1, bdi_name: 'BDI padrão', bdi_slug: 'padrao', composition_count: 0, created_at: '2026-12-01T10:00:00Z' }],
    services: [
      {
        id: 100, label: 1, code: 'S-01', description: 'Roçada manual', unit: 'm²', quantity: '500.0000', group_id: 5,
        compositions: [
          { id: 7, label: 1, composition_id: '4805751', reference_base_date: '2023-07-01', factor: '0.500000', budget_bdi_id: null },
        ],
      },
    ],
  };

  it('soma dos planos: edita e exclui serviço e composição no plano', fakeAsync(() => {
    setup(WRITER, LIST(), { plano: '1' }, BUDGET_WITH_COMPOSITION);
    flushDetail(1);
    render();
    expect(component.editsStructure).toBeTrue();
    expect(element('[data-testid="add-composition-S-01"]')).not.toBeNull();
    expect(element('[data-testid="structure-in-budget"]')).toBeNull();

    element<HTMLButtonElement>('[data-testid="edit-service-S-01"]').click();
    render();
    component.serviceEdit.description = 'Roçada mecanizada';
    component.saveService(component.services[0]);
    const update = http.expectOne(url('atualizar-servico'));
    expect(update.request.body).toEqual({
      service_id: 100, code: 'S-01', description: 'Roçada mecanizada', unit: 'm²', quantity: '500', group_id: 5,
    });
    update.flush({ ...BUDGET_WITH_COMPOSITION.services[0], description: 'Roçada mecanizada' });
    flushList();
    flushDetail(1);
    render();
    expect(component.editingServiceId).toBeNull();

    element<HTMLButtonElement>('[data-testid="edit-composition-7"]').click();
    render();
    component.compositionEdit = { factor: '0,75', budgetBdiId: '3' };
    component.saveComposition(component.services[0]);
    const composition = http.expectOne(url('atualizar-composicao-orcamento'));
    expect(composition.request.body).toEqual({ budget_composition_id: 7, factor: '0.75', budget_bdi_id: 3 });
    composition.flush({ ...BUDGET_WITH_COMPOSITION.services[0].compositions[0], factor: '0.750000', budget_bdi_id: 3 });
    flushList();
    flushDetail(1);
    render();

    component.removeComposition(component.services[0], 7);
    http.expectOne((r) => r.url === url('remover-composicao')).flush(null);
    flushList();
    flushDetail(1);
    render();
    expect(element('[data-testid="plans-message"]').textContent).toContain('4805751 removida');

    component.deleteService(component.services[0]);
    http.expectOne((r) => r.url === url('excluir-servico')).flush(null);
    flushList();
    flushDetail(1);
    render();
    expect(element('[data-testid="plans-message"]').textContent).toContain('S-01 excluído');
  }));

  it('quantidades digitadas: serviços e composições se editam no orçamento', fakeAsync(() => {
    setup(WRITER, { ...LIST(), quantity_source: 'MANUAL' }, { plano: '1' }, BUDGET_WITH_COMPOSITION);
    flushDetail(1, { ...DETAIL(1), quantity_source: 'MANUAL' });
    render();
    tick(); // [disabled] com ngModel vale no ciclo seguinte
    render();
    expect(component.editsStructure).toBeFalse();
    expect(element('[data-testid="add-composition-S-01"]')).toBeNull();
    // Plano só para consulta: editar, excluir e incluir inabilitados; só o novo plano se cria.
    expect(component.locked).toBeTrue();
    expect(component.editable).toBeFalse();
    const disabled = (selector: string) => element<HTMLButtonElement>(selector).disabled;
    expect(disabled('[data-testid="new-plan"]')).toBeFalse();
    expect(disabled('[data-testid="edit-plan"]')).toBeTrue();
    expect(disabled('[data-testid="delete-plan"]')).toBeTrue();
    expect(disabled('[data-testid="new-group"]')).toBeTrue();
    expect(disabled('[data-testid="new-service"]')).toBeTrue();
    expect(disabled('[data-testid="save-measurements"]')).toBeTrue();
    expect(disabled('[data-testid="edit-service-S-01"]')).toBeTrue();
    expect(disabled('[data-testid="move-S-01"]')).toBeTrue();
    expect(disabled('[data-testid="mode-S-01"]')).toBeTrue();
    expect(element('[data-testid="delete-service-S-01"]')).toBeNull();
    expect(element('[data-testid="edit-composition-7"]')).toBeNull();
    expect(element('[data-testid="structure-in-budget"]')).not.toBeNull();
  }));

  it('quantidades digitadas: avisa que os planos não alteram o orçamento', fakeAsync(() => {
    setup(WRITER, { ...LIST(), quantity_source: 'MANUAL' }, { plano: '1' });
    flushDetail(1, { ...DETAIL(1), quantity_source: 'MANUAL' });
    render();
    expect(element('[data-testid="quantity-source-manual"]')).not.toBeNull();
    expect(element('[data-testid="quantity-source-plans"]')).toBeNull();
  }));

  it('o Revisor só consulta', fakeAsync(() => {
    setup(['budget-engine/listar-planos-trabalho'], LIST(), { plano: '1' });
    flushDetail(1);
    render();
    render();
    expect(element('[data-testid="read-only-profile"]')).not.toBeNull();
    expect(element('[data-testid="new-plan"]')).toBeNull();
    expect(element('[data-testid="save-measurements"]')).toBeNull();
    expect(element('[data-testid="move-S-01"]')).toBeNull();
    expect(element('[data-testid="inventory-S-01"]').tagName).not.toBe('INPUT');
  }));
});
