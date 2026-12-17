import {
  Component,
  computed,
  input,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';

import { TimelineMonth } from '../../../models/timeline.models';

const WIDTH = 960;
const HEIGHT = 280;
const MARGIN = { top: 16, right: 24, bottom: 36, left: 48 };
const PLOT_WIDTH = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = HEIGHT - MARGIN.top - MARGIN.bottom;
const BASELINE = MARGIN.top + PLOT_HEIGHT;

const GAP = 2;
const RADIUS = 4;
const MAX_BAR = 40;

/** Acima disso, os marcadores da linha poluem: fica só a linha. */
const MAX_MARKERS = 36;

/** Rótulos do eixo x: no máximo este número; os demais meses ficam sem. */
const MAX_LABELS = 12;

interface CurveMonth {
  index: number;
  month: TimelineMonth;
  path: string;
  center: number;
  bandX: number;
  bandWidth: number;
  lineY: number;
  showLabel: boolean;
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
 * Curva S do cronograma: o percentual executado em cada mês em barras e o
 * acumulado em linha, no mesmo eixo de 0 a 100 %. Os valores vêm do
 * budget-engine; o componente só desenha.
 */
@Component({
  selector: 'app-timeline-curve',
  standalone: true,
  templateUrl: './timeline-curve.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './timeline-curve.component.scss',
})
export class TimelineCurveComponent {
  readonly months = input.required<TimelineMonth[]>();

  readonly monthlyPercentages = input.required<number[]>();

  readonly accumulatedPercentages = input.required<number[]>();

  readonly monthlyValues = input.required<string[]>();

  readonly accumulatedValues = input.required<string[]>();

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

  readonly points = computed<CurveMonth[]>(() => {
    const months = this.months();
    const monthly = this.monthlyPercentages();
    const accumulated = this.accumulatedPercentages();
    const band = months.length ? PLOT_WIDTH / months.length : 0;
    const barWidth = Math.max(1, Math.min(MAX_BAR, band - GAP));
    const step = Math.max(1, Math.ceil(months.length / MAX_LABELS));

    return months.map((month, index) => {
      const bandX = round(MARGIN.left + index * band);
      const center = round(bandX + band / 2);

      return {
        index,
        month,
        path: barPath(
          round(center - barWidth / 2),
          y(monthly[index] ?? 0),
          round(barWidth),
        ),
        center,
        bandX,
        bandWidth: round(band),
        lineY: y(accumulated[index] ?? 0),
        showLabel: index % step === 0,
      };
    });
  });

  /** A linha parte de 0 % no início do primeiro mês. */
  readonly linePoints = computed(() => {
    const points = this.points();
    if (!points.length) {
      return '';
    }
    return [
      `${MARGIN.left},${BASELINE}`,
      ...points.map((point) => `${point.center},${point.lineY}`),
    ].join(' ');
  });

  readonly showMarkers = computed(() => this.months().length <= MAX_MARKERS);

  readonly hoveredPoint = computed(() => {
    const index = this.hovered();
    return index === null ? null : (this.points()[index] ?? null);
  });

  /** Posição da dica em % da largura, para acompanhar o SVG responsivo. */
  readonly tooltipLeft = computed(() => {
    const point = this.hoveredPoint();
    return point ? (point.center / WIDTH) * 100 : 0;
  });

  readonly tooltipFlip = computed(() => this.tooltipLeft() > 60);

  readonly summary = computed(() => {
    const months = this.months();
    const accumulated = this.accumulatedPercentages();
    const half = accumulated.findIndex((value) => value >= 50);

    return (
      `Curva S de ${months.length} meses` +
      (half >= 0
        ? `: metade do valor executada até ${months[half].label}`
        : '') +
      '. Os valores estão na tabela acima.'
    );
  });

  percent(value: number | undefined): string {
    return `${PERCENT.format(value ?? 0)}%`;
  }

  show(index: number): void {
    this.hovered.set(index);
  }

  hide(): void {
    this.hovered.set(null);
  }
}
