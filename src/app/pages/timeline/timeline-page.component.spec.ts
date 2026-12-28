import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';

import {
  TimelinePageComponent,
  evenPercentages,
} from './timeline-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { ApiBudgetSchedule } from '../../core/integrations/budget/budget-api.models';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { of } from 'rxjs';
import { detectOnPush } from '../../core/view/detect-on-push.testing';

const GET_URL = integrationUrl('budget-engine', 'consultar-cronograma');
const PUT_URL = integrationUrl('budget-engine', 'atualizar-cronograma');
const DELETE_URL = integrationUrl('budget-engine', 'excluir-cronograma');

const EMPTY: ApiBudgetSchedule = {
  budget_id: 1,
  budget_status: 'DRAFT',
  monetary_base_date: '2023-07-01',
  schedule: null,
  issues: [],
};

const SCHEDULE: ApiBudgetSchedule = {
  budget_id: 1,
  budget_status: 'DRAFT',
  calculation_id: 'calc',
  monetary_base_date: '2023-07-01',
  schedule: {
    duration_months: 2,
    start_month: '2027-12-01',
    updated_at: '2026-12-12T10:00:00Z',
    months: [
      { number: 1, date: '2027-12-01', label: 'DEZ/27' },
      { number: 2, date: '2028-01-01', label: 'JAN/28' },
    ],
    services: [
      {
        service_id: 7,
        code: 'S1',
        description: 'Serviço 1',
        unit: 'm',
        quantity: '100.000000',
        total_value: '4021.25',
        percentages: ['60.0000', '40.0000'],
        values: ['2412.75', '1608.50'],
        default_distribution: false,
      },
      {
        service_id: 8,
        code: 'S2',
        description: 'Serviço 2',
        unit: 'm',
        quantity: '2.000000',
        total_value: '3.40',
        percentages: ['50.0000', '50.0000'],
        values: ['1.70', '1.70'],
        default_distribution: true,
      },
    ],
    totals: {
      total_value: '4024.65',
      monthly_average: '2012.33',
      monthly_values: ['2414.45', '1610.20'],
      monthly_percentages: ['59.9916', '40.0084'],
      accumulated_values: ['2414.45', '4024.65'],
      accumulated_percentages: ['59.9916', '100.0000'],
    },
  },
  issues: [],
};

describe('TimelinePageComponent', () => {
  let fixture: ComponentFixture<TimelinePageComponent>;
  let component: TimelinePageComponent;
  let http: HttpTestingController;

  const text = (): string => fixture.nativeElement.textContent;
  const element = (selector: string): HTMLElement =>
    fixture.nativeElement.querySelector(selector);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TimelinePageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ budgetId: '1' }) },
          },
        },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TimelinePageComponent);
    component = fixture.componentInstance;
    detectOnPush(fixture);
  });

  afterEach(() => http.verify());

  const flushGet = (body: ApiBudgetSchedule = SCHEDULE) => {
    const request = http.expectOne((r) => r.url === GET_URL);
    expect(request.request.params.get('budget_id')).toBe('1');
    request.flush(body);
    detectOnPush(fixture);
  };

  it('distribui 100 % igualmente e fecha a soma no último mês', () => {
    http.expectOne((r) => r.url === GET_URL).flush(EMPTY);
    expect(evenPercentages(3)).toEqual([33.3333, 33.3333, 33.3334]);
    expect(evenPercentages(24).reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
  });

  it('sem cronograma mostra o formulário para criar', () => {
    flushGet(EMPTY);
    expect(text()).toContain('ainda não tem cronograma');
    expect(element('[data-testid="schedule-submit"]')?.getAttribute('aria-label')).toBe('Criar cronograma');
    expect(element('app-timeline-curve')).toBeNull();
  });

  it('cria o cronograma com prazo e mês de início', () => {
    flushGet(EMPTY);
    component.configurationForm.setValue({
      durationMonths: 2,
      startMonth: '2027-12',
    });
    component.saveConfiguration();

    const request = http.expectOne(PUT_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      budget_id: 1,
      duration_months: 2,
      start_month: '2027-12',
    });
    request.flush(SCHEDULE);
    detectOnPush(fixture);

    expect(element('[data-testid="timeline-total"]').textContent).toContain(
      '4.024,65',
    );
  });

  it('mostra meses, percentuais, valores, totais e a curva S', () => {
    flushGet();
    const headers = (): string => element('thead').textContent ?? '';
    expect(headers()).toContain('DEZ/27');
    expect(headers()).not.toContain('JAN/28');
    expect(text()).toContain('60,00%');
    expect(text()).toContain('*');
    // O cronograma do orçamento (Análises) não tem Imprimir / PDF.
    expect(element('[data-testid="print-schedule"]')).toBeNull();
    expect(text()).not.toContain('Imprimir');

    component.selectView('FINANCEIRO');
    detectOnPush(fixture);
    expect(text()).toContain('2.412,75');
    expect(text()).toContain('2.414,45');

    component.selectYear('2028');
    detectOnPush(fixture);
    expect(headers()).toContain('JAN/28');
    expect(text()).toContain('4.024,65');

    expect(
      fixture.nativeElement.querySelectorAll('app-timeline-curve path.bar')
        .length,
    ).toBe(2);
    expect(
      fixture.nativeElement.querySelector('app-timeline-curve polyline.line'),
    ).not.toBeNull();
  });

  it('edita os percentuais e grava a distribuição de todos os serviços', () => {
    flushGet();
    component.startEditing();
    detectOnPush(fixture);

    const inputs = fixture.nativeElement.querySelectorAll(
      'input.percent-input',
    ) as NodeListOf<HTMLInputElement>;
    expect(inputs.length).toBe(2);

    inputs[0].value = '70';
    inputs[0].dispatchEvent(new Event('change'));
    detectOnPush(fixture);
    expect(component.draftIsValid).toBeFalse();
    expect(element('tr.invalid-row')).not.toBeNull();

    component.selectYear('2028');
    detectOnPush(fixture);
    const january = fixture.nativeElement.querySelector(
      'input.percent-input',
    ) as HTMLInputElement;
    january.value = '30';
    january.dispatchEvent(new Event('change'));
    detectOnPush(fixture);
    expect(component.draftIsValid).toBeTrue();

    component.saveDistribution();
    const request = http.expectOne(PUT_URL);
    expect(request.request.body).toEqual({
      budget_id: 1,
      duration_months: 2,
      start_month: '2027-12',
      distributions: [
        { service_id: 7, percentages: ['70', '30'] },
        { service_id: 8, percentages: ['50', '50'] },
      ],
    });
    request.flush(SCHEDULE);
    detectOnPush(fixture);
    expect(component.editing).toBeFalse();
  });

  it('pede confirmação antes de mudar o prazo', () => {
    flushGet();
    const confirm = spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(false));
    component.configurationForm.controls.durationMonths.setValue(3);
    component.saveConfiguration();
    expect(confirm).toHaveBeenCalled();
    http.expectNone(PUT_URL);
  });

  it('mostra a recusa do backend', () => {
    flushGet();
    component.configurationForm.controls.startMonth.setValue('2028-01');
    component.saveConfiguration();
    http
      .expectOne(PUT_URL)
      .flush(
        { detail: 'Orçamento finalizado não pode ser alterado.' },
        { status: 409, statusText: 'Conflict' },
      );
    detectOnPush(fixture);
    expect(element('[role="alert"]').textContent).toContain('finalizado');
  });

  it('exclui o cronograma depois de confirmar', () => {
    flushGet();
    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    component.deleteSchedule();
    const request = http.expectOne((r) => r.url === DELETE_URL);
    expect(request.request.params.get('budget_id')).toBe('1');
    request.flush(null, { status: 204, statusText: 'No Content' });
    flushGet(EMPTY);
    expect(element('[data-testid="schedule-submit"]')?.getAttribute('aria-label')).toBe('Criar cronograma');
  });

  it('orçamento finalizado fica só para consulta', () => {
    flushGet({ ...SCHEDULE, budget_status: 'FINALIZED' });
    expect(component.readOnly).toBeTrue();
    expect(text()).toContain('somente para consulta');
    expect(element('.edit-distribution')).toBeNull();
    expect(component.configurationForm.disabled).toBeTrue();
  });

  it('sem cálculo mostra as issues e nenhuma curva', () => {
    flushGet({
      ...SCHEDULE,
      schedule: { ...SCHEDULE.schedule!, totals: null },
      issues: [
        {
          code: 'COMPOSITION_NOT_FOUND',
          severity: 'CRITICAL',
          entity: 'CompositionItem',
          entity_id: '9999999',
          message: 'Composição não encontrada: 9999999',
        },
      ],
    });
    expect(text()).toContain('Composição não encontrada');
    expect(text()).toContain('Sem o cálculo do orçamento não há curva.');
  });

  it('orçamento inexistente mostra a mensagem', () => {
    http
      .expectOne((r) => r.url === GET_URL)
      .flush({ detail: 'Not found' }, { status: 404, statusText: 'Not Found' });
    detectOnPush(fixture);
    expect(text()).toContain('Orçamento não encontrado');
  });
});

describe('TimelinePageComponent — planos de trabalho (UC12)', () => {
  let fixture: ComponentFixture<TimelinePageComponent>;
  let component: TimelinePageComponent;
  let http: HttpTestingController;

  const text = (): string => fixture.nativeElement.textContent;
  const element = (selector: string): HTMLElement =>
    fixture.nativeElement.querySelector(selector);

  const setup = (params: Record<string, string>) => {
    TestBed.configureTestingModule({
      imports: [TimelinePageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap(params) } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TimelinePageComponent);
    component = fixture.componentInstance;
    detectOnPush(fixture);
  };

  afterEach(() => http.verify());

  it('cronograma do plano: lê e grava pelas operações do plano', () => {
    setup({ budgetId: '1', planId: '5' });
    const get = http.expectOne((r) => r.url === integrationUrl('budget-engine', 'consultar-cronograma-plano-trabalho'));
    expect(get.request.params.get('plan_id')).toBe('5');
    get.flush({
      ...SCHEDULE,
      plan_id: 5,
      plan_name: '2026',
      plan_start_date: '2026-01-01',
      plan_end_date: '2026-12-31',
    });
    detectOnPush(fixture);

    expect(element('[data-testid="timeline-plan"]').textContent).toContain('2026');
    expect(text()).toContain('01/01/2026 a 31/12/2026');
    expect(component.readOnly).toBeFalse();

    component.startEditing();
    component.saveDistribution();
    const put = http.expectOne((r) => r.url === integrationUrl('budget-engine', 'gravar-cronograma-plano-trabalho'));
    expect(put.request.body.plan_id).toBe(5);
    expect(put.request.body.distributions.length).toBe(2);
    put.flush({ ...SCHEDULE, plan_id: 5, plan_name: '2026' });
  });

  it('soma dos planos: somente leitura, com a lista de planos', () => {
    setup({ budgetId: '1' });
    http.expectOne((r) => r.url === GET_URL).flush({
      ...SCHEDULE,
      aggregated: true,
      plans: [
        { plan_id: 5, name: '2026', start_month: '2027-12-01', duration_months: 2, total_value: '4024.65' },
        { plan_id: 6, name: '2027', start_month: null, duration_months: null, total_value: null },
      ],
      issues: [
        {
          code: 'WORK_PLAN_WITHOUT_SCHEDULE',
          severity: 'WARNING',
          entity: 'WorkPlan',
          entity_id: '6',
          message: 'O plano 2027 não tem cronograma.',
        },
        ...[5, 6].map((id) => ({
          code: 'SERVICE_ITEM_NOT_PLANNED',
          severity: 'WARNING',
          entity: 'ServiceItem',
          entity_id: String(id),
          message: 'O serviço S2 não tem quantidade nos planos de trabalho e ficou fora do cálculo.',
        })),
      ],
    });
    detectOnPush(fixture);

    expect(component.readOnly).toBeTrue();
    expect(element('[data-testid="timeline-aggregated"]')).not.toBeNull();
    expect(element('[data-testid="timeline-plan-2026"]').textContent).toContain('dez/2027');
    expect(element('[data-testid="timeline-plan-2027"]').textContent).toContain('sem cronograma');
    expect(text()).toContain('O plano 2027 não tem cronograma.');
    expect(fixture.nativeElement.querySelectorAll('.alert--warning.timeline-issue').length).toBe(2);
    expect(element('.alert--danger.timeline-issue')).toBeNull();
    expect(element('.configuration-card')).toBeNull();
    expect(element('.edit-distribution')).toBeNull();
  });

  it('quantidades digitadas sem cronograma próprio: meses dos planos, só consulta', () => {
    setup({ budgetId: '1' });
    http.expectOne((r) => r.url === GET_URL).flush({
      ...SCHEDULE,
      aggregated: true,
      plans_calendar: true,
      plans: [{ plan_id: 5, name: '2026', start_month: '2027-12-01', duration_months: 2, total_value: '4024.65' }],
    });
    detectOnPush(fixture);
    expect(component.data?.plansCalendar).toBeTrue();
    expect(component.readOnly).toBeTrue();
    expect(element('[data-testid="timeline-plans-calendar"]')).not.toBeNull();
    expect(element('[data-testid="timeline-aggregated"]')).toBeNull();
  });
});
