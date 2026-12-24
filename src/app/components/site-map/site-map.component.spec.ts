import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SiteMapComponent, straightKm } from './site-map.component';

describe('SiteMapComponent', () => {
  let fixture: ComponentFixture<SiteMapComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(SiteMapComponent);
    fixture.componentRef.setInput('legend', [{ key: 'refinaria', label: 'Refinaria', color: '#c2620a' }]);
    fixture.componentRef.setInput('places', [
      { id: 1, latitude: -19.9771, longitude: -44.0957, label: 'REGAP', kind: 'refinaria', line: true },
    ]);
    fixture.componentRef.setInput('latitude', -19.9191);
    fixture.componentRef.setInput('longitude', -43.9386);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('desenha o canteiro, a origem e a linha, com a legenda', () => {
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[data-testid="site-map"]')).not.toBeNull();
    expect(element.querySelectorAll('path.leaflet-interactive').length).toBe(2);
    expect(element.querySelectorAll('.leaflet-overlay-pane path').length).toBe(3);
    expect(element.textContent).toContain('Canteiro de obras');
    expect(element.textContent).toContain('Refinaria');
  });

  it('distância em linha reta como no budget-engine (haversine)', () => {
    // Praça Sete (BH) → REGAP: 17,6 km (asphalt/tests).
    const km = straightKm({ latitude: -19.9191, longitude: -43.9386 }, { latitude: -19.9771, longitude: -44.0957 });
    expect(km).toBeCloseTo(17.6, 1);
  });
});
