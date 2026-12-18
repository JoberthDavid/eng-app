import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BudgetFitPageComponent, fractionPercent, percentToFraction } from './budget-fit-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { ApiBudgetFit } from '../../core/integrations/budget/budget-api.models';

const GET_URL = integrationUrl('budget-engine', 'consultar-fit-orcamento');
const SAVE_URL = integrationUrl('budget-engine', 'gravar-fit-orcamento');

/** Exemplo do Anexo 01/2017 reduzido a dois trechos e um centro urbano. */
const FIT: ApiBudgetFit = {
  budget_id: 1,
  budget_status: 'DRAFT',
  configured: true,
  method: 'DNIT_2017_GRAFICO_01',
  methods: [{ code: 'DNIT_2017_GRAFICO_01', label: 'DNIT — Anexo 01/2017, Gráfico 01' }],
  base_year: 2019,
  target_year: 2024,
  growth_rate: '0.0300',
  compositions: [
    { id: 11, service_id: 1, service_code: 'S1', service_description: 'Serviço 1', composition_id: '0307731', fit_applies: true },
    { id: 12, service_id: 2, service_code: 'S2', service_description: 'Serviço 2', composition_id: '0307731', fit_applies: false },
  ],
  curve: { origin_vmd: 2000, vmd_per_percent: 600, checked_min_vmd: 2796, checked_max_vmd: 3883 },
  stretches: [
    {
      snv: '010BG00090', start: 'ENTR GO-118(A)', end: 'ENTR GO-430(A)', length_km: '5.000',
      base_vmd: 3006, projected_vmd: 3485, proportion: '0.2500', fit: '0.0248', weighted_fit: '0.0062',
    },
    {
      snv: '010BG00095', start: 'ENTR GO-430(A)', end: 'ENTR GO-430(B)', length_km: '15.000',
      base_vmd: 2412, projected_vmd: 2796, proportion: '0.7500', fit: '0.0133', weighted_fit: '0.0100',
    },
  ],
  urban_centers: [
    { city: "São João d'Aliança", perimeter_km: '2.000', factor: '0.0500', proportion: '0.1000', interference: '0.0050' },
  ],
  result: {
    total_km: '20.000', weighted_vmd: 2968, weighted_fit: '0.0162', urban_interference: '0.0050', fit: '0.0212',
  },
  issues: [],
};

describe('BudgetFitPageComponent', () => {
  let fixture: ComponentFixture<BudgetFitPageComponent>;
  let component: BudgetFitPageComponent;
  let http: HttpTestingController;

  const text = (): string => fixture.nativeElement.textContent;
  const element = <T extends HTMLElement>(selector: string): T => fixture.nativeElement.querySelector(selector);
  const type = (selector: string, value: string) => {
    const input = element<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  function setup(permissions: string[]): void {
    TestBed.configureTestingModule({
      imports: [BudgetFitPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ budgetId: '1' }) } } },
      ],
    });
    TestBed.inject(AuthService).user.set({
      id: '1', email: 'orc@example.com', is_active: true, is_superuser: false, permissions,
    } as never);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetFitPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const flushGet = (body: ApiBudgetFit = FIT) => {
    const request = http.expectOne((r) => r.url === GET_URL);
    expect(request.request.params.get('budget_id')).toBe('1');
    request.flush(body);
    fixture.detectChanges();
  };

  const WRITER = ['budget-engine/consultar-fit-orcamento', 'budget-engine/gravar-fit-orcamento'];

  afterEach(() => http?.verify());

  it('converte frações e porcentagens', () => {
    expect(fractionPercent('0.0193')).toBe('1,93%');
    expect(fractionPercent(null)).toBe('—');
    expect(percentToFraction('3')).toBe('0.0300');
    expect(percentToFraction('1,5')).toBe('0.0150');
    expect(percentToFraction('abc')).toBeNull();
  });

  it('mostra o FIT resultante, os trechos e os centros urbanos', fakeAsync(() => {
    setup(WRITER);
    flushGet();
    tick();
    fixture.detectChanges();
    expect(element('[data-testid="fit-result"]').textContent).toContain('2,12%');
    const summary = element('[data-testid="fit-summary"]').textContent ?? '';
    expect(summary).toContain('1,62%');
    expect(summary).toContain('1 de 2');  // composições com FIT
    const stretches = element('[data-testid="stretches-table"]').textContent ?? '';
    expect(stretches).toContain('3.485');
    expect(stretches).toContain('2,48%');
    expect(stretches).toContain('100,00%');
    expect(element<HTMLInputElement>('[data-testid="snv-0"]').value).toBe('010BG00090');
    expect(element<HTMLInputElement>('[data-testid="factor-0"]').value).toBe('5');
    expect(element('[data-testid="urban-table"]').textContent).toContain('0,50%');
    expect(element('[data-testid="fit-composition-11"]').textContent).toContain('Sim · 2,12%');
    expect(element('[data-testid="fit-composition-12"]').textContent).toContain('Não');
    expect(element('[data-testid="fit-mark-link"]').getAttribute('href')).toBe('/orcamentos/1');
    expect(text()).toContain('DNIT — Anexo 01/2017, Gráfico 01');
  }));

  it('grava tudo de uma vez, com frações e as listas inteiras', fakeAsync(() => {
    setup(WRITER);
    flushGet();
    tick();
    fixture.detectChanges();
    type('[data-testid="vmd-1"]', '2500');
    element<HTMLButtonElement>('[data-testid="add-urban-center"]').click();
    fixture.detectChanges();
    type('[data-testid="city-1"]', 'Alto Paraíso');
    type('[data-testid="perimeter-1"]', '2,8');
    type('[data-testid="factor-1"]', '2,5');
    tick();
    fixture.detectChanges();
    expect(element('[data-testid="fit-dirty"]')).not.toBeNull();

    element<HTMLButtonElement>('[data-testid="save-fit"]').click();
    const request = http.expectOne(SAVE_URL);
    expect(request.request.method).toBe('PUT');
    const body = request.request.body;
    expect(body).toEqual(jasmine.objectContaining({
      budget_id: 1,
      method: 'DNIT_2017_GRAFICO_01',
      base_year: 2019,
      target_year: 2024,
      growth_rate: '0.0300',
    }));
    expect(body.service_ids).toBeUndefined();
    expect(body.stretches[1]).toEqual({
      snv: '010BG00095', start: 'ENTR GO-430(A)', end: 'ENTR GO-430(B)', length_km: '15', base_vmd: 2500,
    });
    expect(body.urban_centers[1]).toEqual({ city: 'Alto Paraíso', perimeter_km: '2.8', factor: '0.0250' });
    request.flush(FIT);
    fixture.detectChanges();
    expect(element('[data-testid="fit-message"]')).not.toBeNull();
    expect(component.dirty).toBeFalse();
  }));

  it('não grava ano alvo anterior, fator acima de 5% nem trecho sem SNV', fakeAsync(() => {
    setup(WRITER);
    flushGet();
    tick();
    type('#fit-target-year', '2018');
    tick();
    expect(component.targetYearInvalid).toBeTrue();
    type('#fit-target-year', '2024');
    type('[data-testid="factor-0"]', '6');
    tick();
    expect(component.factorInvalid(component.draft!.urban_centers[0])).toBeTrue();
    type('[data-testid="factor-0"]', '5');
    element<HTMLButtonElement>('[data-testid="add-stretch"]').click();
    tick();
    fixture.detectChanges();
    expect(component.invalid).toBeTrue();
    expect(element<HTMLButtonElement>('[data-testid="save-fit"]').disabled).toBeTrue();
    element<HTMLButtonElement>('[data-testid="remove-stretch-2"]').click();
    tick();
    fixture.detectChanges();
    expect(component.invalid).toBeFalse();
  }));

  it('sem FIT gravado avisa e deixa gravar os padrões', fakeAsync(() => {
    setup(WRITER);
    flushGet({ ...FIT, configured: false, stretches: [], urban_centers: [] });
    tick();
    fixture.detectChanges();
    expect(element('[data-testid="fit-not-configured"]')).not.toBeNull();
    expect(element<HTMLButtonElement>('[data-testid="save-fit"]').disabled).toBeFalse();
  }));

  it('o Revisor só consulta', fakeAsync(() => {
    setup(['budget-engine/consultar-fit-orcamento']);
    flushGet();
    tick();
    fixture.detectChanges();
    expect(element('[data-testid="read-only-profile"]')).not.toBeNull();
    expect(element('[data-testid="save-fit"]')).toBeNull();
    expect(element('[data-testid="add-stretch"]')).toBeNull();
    expect(element<HTMLInputElement>('[data-testid="snv-0"]').disabled).toBeTrue();
  }));

  it('mostra os avisos do cálculo', () => {
    setup(WRITER);
    flushGet({
      ...FIT,
      issues: [{ code: 'FIT_CURVE_UNCHECKED', severity: 'WARNING', entity_id: '010BG00090', message: 'Curva não conferida.' }],
    });
    expect(text()).toContain('Curva não conferida.');
  });
});
