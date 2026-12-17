import {
  Component,
  computed,
  input,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';

import { AbcClass, AbcCurveItem } from '../../../../models/abc.models';

const WIDTH = 960;
const HEIGHT = 300;
const MARGIN = { top: 16, right: 72, bottom: 44, left: 48 };
const PLOT_WIDTH = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = HEIGHT - MARGIN.top - MARGIN.bottom;
const BASELINE = MARGIN.top + PLOT_HEIGHT;
const GAP = 2;
const RADIUS = 4;
const MAX_BAR = 48;
/** Acima disso, os marcadores da linha poluem: fica só a linha. */
const MAX_MARKERS = 40;
/** Acima disso, o eixo x não numera cada item. */
const MAX_TICKS = 25;

interface ParetoBar {
  index: number;
  item: AbcCurveItem;
  path: string;
  center: number;
  bandX: number;
  bandWidth: number;
  lineY: number;
}

interface ClassSegment {
  classification: AbcClass;
  x1: number;
  x2: number;
  center: number;
}

/** Coordenadas com 2 casas: o SVG fica limpo e sem resíduo de ponto flutuante. */
function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function y(value: number): number {
  const clamped = Math.max(0, Math.min(100, value));
  return round(MARGIN.top + PLOT_HEIGHT * (1 - clamped / 100));
}

/** Barra com o topo arredondado (4px) e a base reta, presa ao eixo. */
function barPath(x: number, top: number, width: number): string {
  const height = BASELINE - top;
  const r = Math.min(RADIUS, width / 2, height);

  if (height <= 0) {
    return '';
  }

  return [
    `M${x},${BASELINE}`,
    `L${x},${top + r}`,
    `Q${x},${top} ${x + r},${top}`,
    `L${x + width - r},${top}`,
    `Q${x + width},${top} ${x + width},${top + r}`,
    `L${x + width},${BASELINE}`,
    'Z',
  ].join(' ');
}

const PERCENT = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Curva ABC (gráfico de Pareto): a participação de cada item em
 * barras e o acumulado em linha, no mesmo eixo de 0 a 100 %, com os
 * limites das classes. Os valores vêm do budget-engine; o componente
 * só desenha.
 */
@Component({
  selector: 'app-abc-pareto-chart',
  standalone: true,
  templateUrl: './abc-pareto-chart.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './abc-pareto-chart.component.scss',
})
export class AbcParetoChartComponent {
  readonly items = input.required<AbcCurveItem[]>();

  /** Nome dos itens na descrição acessível: "composições", "materiais"… */
  readonly itemLabel = input('composições');

  readonly aLimit = input.required<number>();

  readonly bLimit = input.required<number>();

  readonly width = WIDTH;

  readonly height = HEIGHT;

  readonly margin = MARGIN;

  readonly baseline = BASELINE;

  readonly plotRight = MARGIN.left + PLOT_WIDTH;

  readonly hovered = signal<number | null>(null);

  readonly grid = [0, 25, 50, 75, 100].map((value) => ({
    value,
    y: y(value),
    label: `${value}%`,
  }));

  readonly bars = computed<ParetoBar[]>(() => {
    const items = this.items();
    const band = items.length ? PLOT_WIDTH / items.length : 0;
    const barWidth = Math.max(1, Math.min(MAX_BAR, band - GAP));

    return items.map((item, index) => {
      const bandX = round(MARGIN.left + index * band);
      const center = round(bandX + band / 2);
      return {
        index,
        item,
        path: barPath(
          round(center - barWidth / 2),
          y(item.participationValue),
          round(barWidth),
        ),
        center,
        bandX,
        bandWidth: round(band),
        lineY: y(item.accumulatedValue),
      };
    });
  });

  /** O acumulado de cada item, no centro da sua coluna. */
  readonly linePoints = computed(() =>
    this.bars()
      .map((bar) => `${bar.center},${bar.lineY}`)
      .join(' '),
  );

  readonly showMarkers = computed(() => this.items().length <= MAX_MARKERS);

  readonly showTicks = computed(() => this.items().length <= MAX_TICKS);

  readonly limits = computed(() => [
    { label: `${this.formatLimit(this.aLimit())}% · A|B`, y: y(this.aLimit()) },
    { label: `${this.formatLimit(this.bLimit())}% · B|C`, y: y(this.bLimit()) },
  ]);

  /** Faixas do eixo x com a classe de cada trecho de itens. */
  readonly segments = computed<ClassSegment[]>(() => {
    const segments: ClassSegment[] = [];

    for (const bar of this.bars()) {
      const last = segments[segments.length - 1];
      const x2 = bar.bandX + bar.bandWidth;

      if (last && last.classification === bar.item.classification) {
        last.x2 = x2;
        last.center = (last.x1 + x2) / 2;
      } else {
        segments.push({
          classification: bar.item.classification,
          x1: bar.bandX,
          x2,
          center: (bar.bandX + x2) / 2,
        });
      }
    }

    return segments;
  });

  readonly lastPoint = computed(() => {
    const bars = this.bars();
    return bars.length ? bars[bars.length - 1] : null;
  });

  readonly hoveredBar = computed(() => {
    const index = this.hovered();
    return index === null ? null : (this.bars()[index] ?? null);
  });

  /** Posição da dica em % da largura, para acompanhar o SVG responsivo. */
  readonly tooltipLeft = computed(() => {
    const bar = this.hoveredBar();
    return bar ? (bar.center / WIDTH) * 100 : 0;
  });

  readonly tooltipFlip = computed(() => this.tooltipLeft() > 60);

  readonly summary = computed(() => {
    const items = this.items();
    const count = (classification: AbcClass) =>
      items.filter((item) => item.classification === classification).length;
    return (
      `Curva ABC de ${items.length} ${this.itemLabel()}: ` +
      `${count('A')} na classe A, ${count('B')} na B e ${count('C')} na C. ` +
      'Os valores estão na tabela abaixo.'
    );
  });

  show(index: number): void {
    this.hovered.set(index);
  }

  hide(): void {
    this.hovered.set(null);
  }

  segmentWidth(segment: ClassSegment): number {
    return Math.max(0, segment.x2 - segment.x1 - GAP);
  }

  private formatLimit(value: number): string {
    return Number.isInteger(value) ? String(value) : PERCENT.format(value);
  }
}
