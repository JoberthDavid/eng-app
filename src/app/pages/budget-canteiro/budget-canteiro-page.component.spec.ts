import { SITE_MAP_EMPTY } from '../../components/site-map/budget-site-map.testing';
import { By } from '@angular/platform-browser';
import { SiteMapComponent } from '../../components/site-map/site-map.component';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BudgetCanteiroPageComponent, lengthValue, quantityValue } from './budget-canteiro-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { ApiCanteiro, ApiCanteiroInstallationReference } from '../../services/canteiro.service';

const GET_URL = integrationUrl('budget-engine', 'consultar-canteiro');
const SAVE_URL = integrationUrl('budget-engine', 'atualizar-canteiro');
const COMPOSITION_URL = integrationUrl('budget-engine', 'criar-composicao-canteiro');
const CATALOG_URL = integrationUrl('pricebook-engine', 'listar-instalacoes-canteiro');

const REFERENCES: ApiCanteiroInstallationReference[] = [
  { id: 1, nature: 'ROAD_MAINTENANCE', code: 'ESC', name: 'Escritório', container_code: 'C1',
    container_description: 'Contêiner escritório 6 m', unit_area_m2: '14.640', position: 1, reference: 'SICRO' },
  { id: 2, nature: 'ROAD_MAINTENANCE', code: 'ALM', name: 'Almoxarifado', container_code: 'C1',
    container_description: 'Contêiner escritório 6 m', unit_area_m2: '14.640', position: 2, reference: 'SICRO' },
  { id: 3, nature: 'ROAD_MAINTENANCE', code: 'REF', name: 'Refeitório', container_code: 'C2',
    container_description: 'Contêiner 12 m', unit_area_m2: '29.280', position: 3, reference: 'SICRO' },
];

const CANTEIRO: ApiCanteiro = {
  id: 1,
  budget_id: 1,
  budget_status: 'DRAFT',
  quantity_source: 'BUDGET',
  nature: 'ROAD_MAINTENANCE',
  segment_length_km: null,
  segment_length_source: null,
  manual_segment_length_km: null,
  cp: null,
  duration_months: null,
  covered_land_ratio: '0.5000',
  feat: '0.0300',
  k2: '1.1100',
  covered_area_m2: '14.640',
  land_area_m2: '29.28',
  container_life_months: 120,
  cmcc: null,
  cmcc_source: '',
  composition: { id: null, code: null, description: null, service_code: null, missing: ['o CMCC (R$/m²) da UF'] },
  installations: [
    { id: 9, catalog_installation_id: 1, installation_code: 'ESC', installation_name: 'Escritório',
      container_code: 'C1', container_description: 'Contêiner escritório 6 m', unit_area_m2: '14.640',
      quantity: 1, position: 1 },
  ],
};

describe('canteiro: valores digitados', () => {
  it('valida quantidade e extensão digitadas', () => {
    expect(quantityValue('')).toBe(0);
    expect(quantityValue('12')).toBe(12);
    expect(quantityValue('1,5')).toBeNull();
    expect(quantityValue('40000')).toBeNull();
    expect(lengthValue('')).toBeNull();
    expect(lengthValue('12,5')).toBe('12.500');
    expect(lengthValue('0')).toBeUndefined();
    expect(lengthValue('abc')).toBeUndefined();
  });
});

describe('BudgetCanteiroPageComponent', () => {
  let fixture: ComponentFixture<BudgetCanteiroPageComponent>;
  let component: BudgetCanteiroPageComponent;
  let http: HttpTestingController;

  function setup(permissions = ['budget-engine/consultar-canteiro', 'budget-engine/atualizar-canteiro']): void {
    TestBed.configureTestingModule({
      imports: [BudgetCanteiroPageComponent],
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
    fixture = TestBed.createComponent(BudgetCanteiroPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function flush(canteiro: ApiCanteiro = CANTEIRO, references = REFERENCES): void {
    http.expectOne((r) => r.url === GET_URL).flush(canteiro);
    http.expectOne((r) => r.url === CATALOG_URL).flush({ results: references });
    fixture.detectChanges();
  }

  const element = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function type(selector: string, value: string): void {
    const input = element(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  /** Ícone de editar: só então as caixas e o mapa se liberam. */
  function edit(): void {
    (element('[data-testid="canteiro-site-edit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  afterEach(() => {
    http.match((r) => r.url.includes('consultar-mapa-canteiro')).forEach((r) => r.flush(SITE_MAP_EMPTY));
    http.verify();
  });

  it('mostra as áreas, os parâmetros da API e pede o cronograma', () => {
    setup();
    flush();
    expect(element('[data-testid="canteiro-covered"]').textContent).toContain('14,64');
    // AT = AC ÷ 0,5.
    expect(element('[data-testid="canteiro-land"]').textContent).toContain('29,28');
    expect(text()).toContain('50%');
    expect(text()).toContain('3%');
    expect(text()).toContain('1,11');
    expect(element('[data-testid="canteiro-duration"]').textContent).toContain('Configurar o cronograma');
    expect(element('[data-testid="canteiro-output"]').textContent).toContain('C1');
    expect((element('[data-testid="canteiro-save"]') as HTMLButtonElement).disabled).toBeTrue();
  });

  it('caixas só se liberam depois do ícone de editar', () => {
    setup();
    flush();
    const quantity = () => element('[data-testid="canteiro-quantity-1"]') as HTMLInputElement;
    expect(quantity().disabled).toBeTrue();
    expect((element('[data-testid="canteiro-length"]') as HTMLInputElement).disabled).toBeTrue();
    expect((element('[data-testid="canteiro-cmcc"]') as HTMLInputElement).disabled).toBeTrue();
    edit();
    expect(quantity().disabled).toBeFalse();
    expect((element('[data-testid="canteiro-cmcc"]') as HTMLInputElement).disabled).toBeFalse();
  });

  it('grava as quantidades e a extensão manual', () => {
    setup();
    flush();
    edit();
    type('[data-testid="canteiro-quantity-3"]', '2');
    type('[data-testid="canteiro-length"]', '125,5');
    expect(element('[data-testid="canteiro-cp"]').textContent).toContain('1,2550');
    // 14,64 + 2 × 29,28.
    expect(element('[data-testid="canteiro-covered"]').textContent).toContain('73,20');
    (element('[data-testid="canteiro-save"]') as HTMLButtonElement).click();

    const request = http.expectOne((r) => r.url === SAVE_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.manual_segment_length_km).toBe('125.500');
    expect(request.request.body.installations.map((row: { quantity: number }) => row.quantity)).toEqual([1, 0, 2]);
    request.flush({ ...CANTEIRO, manual_segment_length_km: '125.500', segment_length_km: '125.500',
                    segment_length_source: 'MANUAL' });
    fixture.detectChanges();
    expect(element('[data-testid="canteiro-message"]').textContent).toContain('gravados');
    expect(component.dirty).toBeFalse();
  });

  it('marca o canteiro de obras no mapa e grava o ponto', () => {
    setup();
    flush({ ...CANTEIRO, site_latitude: null, site_longitude: null });
    expect(element('[data-testid="canteiro-site-map"]')).not.toBeNull();
    expect(element('[data-testid="canteiro-site-coordinates"]').textContent).toContain('Ponto não marcado');
    const map = fixture.debugElement.query(By.directive(SiteMapComponent)).componentInstance;
    expect(map.editable()).toBeFalse(); // só depois do ícone de editar
    (element('[data-testid="canteiro-site-edit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(map.editable()).toBeTrue();
    map.pointChange.emit({ latitude: -15.78, longitude: -47.93 });
    fixture.detectChanges();
    expect(element('[data-testid="canteiro-site-coordinates"]').textContent).toContain('-15,780000, -47,930000');
    (element('[data-testid="canteiro-save"]') as HTMLButtonElement).click();

    const request = http.expectOne((r) => r.url === SAVE_URL);
    expect(request.request.body.site_latitude).toBe('-15.780000');
    expect(request.request.body.site_longitude).toBe('-47.930000');
    request.flush({ ...CANTEIRO, site_latitude: '-15.780000', site_longitude: '-47.930000',
                    site_messages: ['NER recalculado no ponto do canteiro: continua 3.'] });
    fixture.detectChanges();
    expect(element('[data-testid="canteiro-message"]').textContent).toContain('NER recalculado');
    // Gravado, o mapa volta a ficar travado; não há mais "Limpar".
    expect(component.editingSite).toBeFalse();
    expect(map.editable()).toBeFalse();
    expect(element('[data-testid="canteiro-site-clear"]')).toBeNull();
  });

  it('não grava quantidade inválida', () => {
    setup();
    flush();
    edit();
    type('[data-testid="canteiro-quantity-2"]', '-1');
    expect(element('[data-testid="canteiro-invalid"]').textContent).toContain('número inteiro');
    expect((element('[data-testid="canteiro-save"]') as HTMLButtonElement).disabled).toBeTrue();
    component.save();
    http.expectNone((r) => r.url === SAVE_URL);
  });

  it('extensão pelos domínios do SNV não é editável e o prazo vem do cronograma', () => {
    setup();
    flush({ ...CANTEIRO, segment_length_km: '50.000', segment_length_source: 'SNV', duration_months: 18 });
    expect(element('[data-testid="canteiro-length"]')).toBeNull();
    expect(text()).toContain('pelos domínios (SNV)');
    expect(element('[data-testid="canteiro-cp"]').textContent).toContain('0,5000');
    expect(element('[data-testid="canteiro-duration"]').textContent).toContain('18 meses');
  });

  it('mantém a instalação gravada que saiu do catálogo', () => {
    setup();
    flush(CANTEIRO, REFERENCES.slice(1));
    expect(element('[data-testid="canteiro-row-1"]').textContent).toContain('Fora do catálogo');
    expect(component.coveredArea).toBeCloseTo(14.64, 3);
  });

  it('Revisor e orçamento finalizado só consultam', () => {
    setup(['budget-engine/consultar-canteiro']);
    flush();
    expect(element('[data-testid="canteiro-save"]')).toBeNull();
    expect(element('[data-testid="canteiro-site-edit"]')).toBeNull();
    expect(element('[data-testid="canteiro-create-composition"]')).toBeNull();
    expect(element('[data-testid="canteiro-read-only"]')).not.toBeNull();
    expect((element('[data-testid="canteiro-quantity-1"]') as HTMLInputElement).disabled).toBeTrue();
  });

  it('grava o CMCC e cria a composição da Equação 16', () => {
    setup();
    flush({ ...CANTEIRO, duration_months: 24, segment_length_km: '226.500', segment_length_source: 'SNV' });
    edit();
    // P/n × k2 × Cp = 24/120 × 1,11 × 2,265.
    expect(element('[data-testid="canteiro-output"]').textContent).toContain('0,5028300');
    expect(element('[data-testid="canteiro-composition-missing"]').textContent).toContain('CMCC');
    expect((element('[data-testid="canteiro-save"]') as HTMLButtonElement).disabled).toBeTrue();
    expect(element('[data-testid="canteiro-create-composition"]')).toBeNull(); // virou parte do gravar

    type('[data-testid="canteiro-cmcc"]', '2016,41');
    type('[data-testid="canteiro-cmcc-source"]', 'CUB/GO abr/26');
    (element('[data-testid="canteiro-save"]') as HTMLButtonElement).click();
    const save = http.expectOne((r) => r.url === SAVE_URL);
    expect(save.request.body.cmcc).toBe('2016.41');
    expect(save.request.body.cmcc_source).toBe('CUB/GO abr/26');
    expect(save.request.body.container_life_months).toBe(120);
    const ready = { ...CANTEIRO, duration_months: 24, segment_length_km: '226.500', segment_length_source: 'SNV' as const,
                    cmcc: '2016.41', composition: { ...CANTEIRO.composition!, missing: [] } };
    save.flush(ready);
    // Gravado sem pendências, o mesmo clique cria a composição.
    const create = http.expectOne((r) => r.url === COMPOSITION_URL);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ budget_id: 1 });
    create.flush({ ...ready, composition: { id: 7, code: 'PC-0009', description: 'Canteiro', service_code: 'CAN',
                                            missing: [], created: true, messages: ['Composição PC-0009 incluída no serviço CAN com fator 1.'] } });
    fixture.detectChanges();
    expect(element('[data-testid="canteiro-composition-link"]').textContent).toContain('PC-0009');
    expect(element('[data-testid="canteiro-composition-message"]').textContent).toContain('serviço CAN');
    expect(element('[data-testid="canteiro-message"]').textContent).toContain('gravados');
    expect(element('[data-testid="canteiro-save"]').getAttribute('aria-label')).toBe(
      'Gravar quantitativos e atualizar composição',
    );

    // Sem alterações, o ícone só atualiza a composição.
    (element('[data-testid="canteiro-save"]') as HTMLButtonElement).click();
    http.expectNone((r) => r.url === SAVE_URL);
    http.expectOne((r) => r.url === COMPOSITION_URL).flush(ready);
  });

  it('Cp informado prevalece sobre a extensão', () => {
    setup();
    flush({ ...CANTEIRO, duration_months: 24, segment_length_km: '109.200', segment_length_source: 'SNV' });
    edit();
    expect(element('[data-testid="canteiro-cp"]').textContent).toContain('1,0920');
    type('[data-testid="canteiro-cp-input"]', '2,265');
    expect(element('[data-testid="canteiro-cp"]').textContent).toContain('2,2650');
    expect(element('[data-testid="canteiro-cp"]').textContent).toContain('informado');
    // P/n × k2 × Cp = 24/120 × 1,11 × 2,265.
    expect(element('[data-testid="canteiro-output"]').textContent).toContain('0,5028300');
    type('[data-testid="canteiro-cp-input"]', '0');
    expect(element('[data-testid="canteiro-invalid"]').textContent).toContain('Cp');
    type('[data-testid="canteiro-cp-input"]', '2,265');
    type('[data-testid="canteiro-cmcc"]', '2016,41');
    (element('[data-testid="canteiro-save"]') as HTMLButtonElement).click();
    const save = http.expectOne((r) => r.url === SAVE_URL);
    expect(save.request.body.manual_cp).toBe('2.2650');
    save.flush({ ...CANTEIRO, manual_cp: '2.2650', cp: '2.2650', cp_source: 'MANUAL' });
  });

  it('com alterações, grava antes e só então atualiza a composição', () => {
    setup();
    flush({ ...CANTEIRO, duration_months: 24, cmcc: '2016.41', composition: { ...CANTEIRO.composition!, missing: [] } });
    edit();
    type('[data-testid="canteiro-quantity-2"]', '1');
    component.createComposition(); // direto, com alterações, não cria
    http.expectNone((r) => r.url === COMPOSITION_URL);
    (element('[data-testid="canteiro-save"]') as HTMLButtonElement).click();
    http.expectNone((r) => r.url === COMPOSITION_URL);
    http.expectOne((r) => r.url === SAVE_URL)
      .flush({ ...CANTEIRO, duration_months: 24, cmcc: '2016.41', composition: { ...CANTEIRO.composition!, missing: [] } });
    http.expectOne((r) => r.url === COMPOSITION_URL)
      .flush({ ...CANTEIRO, duration_months: 24, cmcc: '2016.41', composition: { ...CANTEIRO.composition!, missing: [] } });
  });

  it('erro ao carregar oferece tentar de novo', () => {
    setup();
    http.expectOne((r) => r.url === CATALOG_URL).flush({ results: [] });
    http.expectOne((r) => r.url === GET_URL).flush({ detail: 'fora do ar' }, { status: 502, statusText: 'Bad Gateway' });
    fixture.detectChanges();
    expect(text()).toContain('Tentar novamente');
  });
});
