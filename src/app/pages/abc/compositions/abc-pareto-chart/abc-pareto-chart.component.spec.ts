import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AbcParetoChartComponent } from './abc-pareto-chart.component';
import { AbcClass, AbcCompositionItem } from '../../../../models/abc.models';

const item = (
  order: number,
  participation: number,
  accumulated: number,
  classification: AbcClass
): AbcCompositionItem => ({
  order,
  code: `C${order}`,
  description: `Composição ${order}`,
  unit: 'm',
  referenceDate: '07/2023',
  quantity: '1',
  unitCost: 'R$ 1,00',
  totalCost: `R$ ${participation},00`,
  totalPrice: `R$ ${participation},00`,
  participation: `${participation},00%`,
  accumulatedParticipation: `${accumulated},00%`,
  classification,
  services: 'S1',
  participationValue: participation,
  accumulatedValue: accumulated
});

const ITEMS = [
  item(1, 70, 70, 'A'),
  item(2, 10, 80, 'A'),
  item(3, 10, 90, 'B'),
  item(4, 5, 95, 'B'),
  item(5, 5, 100, 'C')
];

describe('AbcParetoChartComponent', () => {
  let fixture: ComponentFixture<AbcParetoChartComponent>;
  let component: AbcParetoChartComponent;
  const element = (): HTMLElement => fixture.nativeElement;

  const render = (items = ITEMS) => {
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('aLimit', 80);
    fixture.componentRef.setInput('bLimit', 95);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AbcParetoChartComponent] });
    fixture = TestBed.createComponent(AbcParetoChartComponent);
    component = fixture.componentInstance;
  });

  it('desenha uma barra, um marcador e um ponto da linha por composição', () => {
    render();

    expect(element().querySelectorAll('path.bar').length).toBe(5);
    expect(element().querySelectorAll('circle.marker').length).toBe(5);
    const points = element().querySelector('polyline.line')!.getAttribute('points')!.split(' ');
    expect(points.length).toBe(5);
    // O primeiro ponto fica no topo da primeira barra (70 %); o último, em 100 %.
    expect(points[0].split(',')[1]).toBe(String(16 + 240 * 0.3));
    expect(points[4].split(',')[1]).toBe('16');
  });

  it('a altura das barras segue a participação', () => {
    render();

    const tops = component.bars().map(bar => Number(bar.path.split(' ')[2].slice(1).split(',')[1]));
    // 70 % fica bem mais alto (y menor) que 10 %.
    expect(tops[0]).toBeLessThan(tops[1]);
    expect(component.bars()[1].lineY).toBeCloseTo(16 + 240 * 0.2, 5);
  });

  it('mostra os limites e as faixas de classe', () => {
    render();

    const limits = Array.from(element().querySelectorAll('.limit-label')).map(el => el.textContent?.trim());
    expect(limits).toEqual(['80% · A|B', '95% · B|C']);
    const segments = Array.from(element().querySelectorAll('.segment-label')).map(el => el.textContent?.trim());
    expect(segments).toEqual(['A', 'B', 'C']);
    expect(element().querySelector('svg')!.getAttribute('aria-label')).toContain('2 na classe A, 2 na B e 1 na C');
  });

  it('a dica aparece ao passar o mouse ou focar a coluna', () => {
    render();

    expect(element().querySelector('.pareto-tooltip')).toBeNull();

    const hits = element().querySelectorAll<SVGRectElement>('rect.hit');
    hits[2].dispatchEvent(new Event('mouseenter'));
    fixture.detectChanges();

    const tooltip = element().querySelector('.pareto-tooltip')!;
    expect(tooltip.textContent).toContain('3º · C3');
    expect(tooltip.textContent).toContain('90,00%');
    expect(element().querySelectorAll('path.bar.dimmed').length).toBe(4);
    expect(element().querySelector('line.crosshair')).not.toBeNull();

    hits[4].dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(element().querySelector('.pareto-tooltip')!.classList).toContain('flip');

    element().querySelector('.pareto-plot')!.dispatchEvent(new Event('mouseleave'));
    fixture.detectChanges();
    expect(element().querySelector('.pareto-tooltip')).toBeNull();
  });

  it('com muitas composições, tira os marcadores e a numeração do eixo', () => {
    const many = Array.from({ length: 60 }, (_, i) => item(i + 1, 100 / 60, ((i + 1) * 100) / 60, 'A'));
    render(many);

    expect(element().querySelectorAll('path.bar').length).toBe(60);
    expect(element().querySelectorAll('circle.marker').length).toBe(0);
    expect(component.showTicks()).toBeFalse();
  });
});
