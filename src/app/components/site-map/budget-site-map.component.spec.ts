import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApiBudgetSiteMap, BudgetSiteMapComponent } from './budget-site-map.component';

const origin = (id: number, kind: string, latitude: string, longitude: string) => ({
  id, name: `Origem ${id}`, kind, municipality: 'Cidade', uf: 'GO', latitude, longitude, straight_km: null,
});

const DATA: ApiBudgetSiteMap = {
  budget_id: 7,
  site: { latitude: '-16.000000', longitude: '-48.000000' },
  ner: {
    calculation_id: 3, ner: 4, latitude: '-16.000000', longitude: '-48.000000',
    stations: [{ code: 'ST1', name: 'Estação 1', latitude: '-16.1', longitude: '-48.1', nere: '4.30', distance_km: '15.2' }],
  },
  origins: [
    origin(1, 'refinaria', '-19.977100', '-44.095700'),
    origin(2, 'distribuidora', '-16.700000', '-49.100000'),
    origin(3, 'distribuidora', '-15.800000', '-47.900000'),
    origin(4, 'refinaria', '-23.000000', '-46.000000'),
  ],
  messages: [],
};

describe('BudgetSiteMapComponent', () => {
  let fixture: ComponentFixture<BudgetSiteMapComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetSiteMapComponent);
  });

  afterEach(() => {
    http.verify();
    fixture.destroy();
  });

  it('já abre com o canteiro, as estações do NER e as origens (3 mais próximas ligadas)', () => {
    fixture.componentRef.setInput('budgetId', 7);
    fixture.componentRef.setInput('latitude', -16);
    fixture.componentRef.setInput('longitude', -48);
    fixture.detectChanges();
    const request = http.expectOne((r) => r.url.includes('consultar-mapa-canteiro'));
    expect(request.request.params.get('budget_id')).toBe('7');
    request.flush(DATA);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.places().map((place) => [place.id, place.kind, place.line])).toEqual([
      ['station-ST1', 'station', true],
      ['origin-1', 'refinaria', true],
      ['origin-2', 'distribuidora', true],
      ['origin-3', 'distribuidora', true],
      ['origin-4', 'refinaria', false],
    ]);
    expect(component.legend().map((item) => item.key)).toEqual(['station', 'refinaria', 'distribuidora']);
    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('Estação pluviométrica (NER)');
    // 5 pontos + canteiro, 4 linhas.
    expect(element.querySelectorAll('.leaflet-overlay-pane path').length).toBe(10);
  });

  it('estações do cálculo da tela do NER no lugar das do vinculado; sem ponto, nada ligado', () => {
    fixture.componentRef.setInput('budgetId', 7);
    fixture.componentRef.setInput('stations', [
      { code: 'N1', name: 'Nova', latitude: -16.2, longitude: -48.2, nere: 3, distanceKm: 10 },
    ]);
    fixture.detectChanges();
    http.expectOne((r) => r.url.includes('consultar-mapa-canteiro')).flush(DATA);
    fixture.detectChanges();
    const places = fixture.componentInstance.places();
    expect(places[0].id).toBe('station-N1');
    expect(places.filter((place) => place.kind !== 'station' && place.line)).toEqual([]);
  });

  it('canteiro movido (ainda não gravado): as estações do NER vinculado saem do mapa', () => {
    fixture.componentRef.setInput('budgetId', 7);
    fixture.componentRef.setInput('latitude', -17);
    fixture.componentRef.setInput('longitude', -48);
    fixture.detectChanges();
    http.expectOne((r) => r.url.includes('consultar-mapa-canteiro')).flush(DATA);
    expect(fixture.componentInstance.places().some((place) => place.kind === 'station')).toBeFalse();
  });

  it('sem orçamento não consulta', () => {
    fixture.detectChanges();
    expect(fixture.componentInstance.places()).toEqual([]);
  });
});
