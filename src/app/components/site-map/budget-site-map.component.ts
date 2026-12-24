import { HttpClient, HttpParams } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';

import { integrationUrl } from '../../core/api/api-url';
import { formatNumber } from '../../core/format/format';
import { SiteMapComponent, SiteMapLegend, SiteMapPlace, SitePoint, straightKm } from './site-map.component';

/** GET budgets/<id>/site-map do budget-engine. */
export interface ApiBudgetSiteMap {
  budget_id: number;
  site: { latitude: string | null; longitude: string | null };
  ner: {
    calculation_id: number;
    ner: number;
    latitude: string;
    longitude: string;
    stations: { code: string; name: string; latitude: string; longitude: string; nere: string; distance_km: string }[];
  } | null;
  origins: {
    id: number;
    name: string;
    kind: string;
    municipality: string;
    uf: string;
    latitude: string;
    longitude: string;
    straight_km: string | null;
  }[];
  messages: string[];
}

/** Estação do NER mostrada no mapa (a do cálculo da tela, ainda não vinculado). */
export interface SiteMapStation {
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  nere: number;
  distanceKm: number;
}

const samePoint = (a: SitePoint, b: SitePoint) =>
  Math.abs(a.latitude - b.latitude) < 5e-7 && Math.abs(a.longitude - b.longitude) < 5e-7;

/** Origens ligadas ao canteiro (Portaria DNIT 1977/2017, art. 5º: as 3 mais próximas). */
export const NEAREST_ORIGINS = 3;

const LEGEND: SiteMapLegend[] = [
  { key: 'station', label: 'Estação pluviométrica (NER)', color: '#35623e' },
  { key: 'refinaria', label: 'Refinaria', color: '#c2620a' },
  { key: 'distribuidora', label: 'Distribuidora', color: '#1f6fb2' },
  { key: 'outra', label: 'Outra origem', color: '#667085' },
];

/**
 * O mapa do canteiro de obras do orçamento, o mesmo nas telas do NER, da
 * instalação de canteiro e dos materiais asfálticos: já abre com o
 * canteiro, as estações do NER vinculado e as refinarias e distribuidoras
 * (as 3 mais próximas ligadas ao canteiro).
 */
@Component({
  selector: 'app-budget-site-map',
  imports: [SiteMapComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-site-map
      [testId]="testId()"
      [latitude]="point()?.latitude ?? null"
      [longitude]="point()?.longitude ?? null"
      [places]="places()"
      [legend]="legend()"
      [editable]="editable()"
      (pointChange)="pointChange.emit($event)"
    />
    @for (message of data()?.messages ?? []; track message) {
      <p class="muted site-map-message" role="status">{{ message }}</p>
    }
  `,
  styles: `.site-map-message { margin: var(--space-2) 0 0; font-size: 0.85rem; }`,
})
export class BudgetSiteMapComponent {
  private readonly http = inject(HttpClient);

  /** Orçamento (null: só os pontos passados, sem consultar). */
  readonly budgetId = input<number | null>(null);
  /** Ponto do canteiro na tela (o gravado ou o marcado e ainda não gravado). */
  readonly latitude = input<number | null>(null);
  readonly longitude = input<number | null>(null);
  /** Estações do cálculo da tela do NER; null = as do NER vinculado (no ponto dele). */
  readonly stations = input<SiteMapStation[] | null>(null);
  /** Mostra as refinarias e distribuidoras. */
  readonly showOrigins = input(true);
  readonly editable = input(false);
  /** Mude para consultar de novo (depois de gravar). */
  readonly reloadKey = input<unknown>(0);
  readonly testId = input('site-map');
  readonly pointChange = output<SitePoint>();

  readonly data = signal<ApiBudgetSiteMap | null>(null);

  constructor() {
    effect(() => {
      const budgetId = this.budgetId();
      this.reloadKey();
      if (!budgetId) {
        this.data.set(null);
        return;
      }
      this.http
        .get<ApiBudgetSiteMap>(integrationUrl('budget-engine', 'consultar-mapa-canteiro'), {
          params: new HttpParams().set('budget_id', budgetId),
        })
        .subscribe({
          next: (data) => this.data.set(data),
          error: () => this.data.set(null),
        });
    });
  }

  /** O ponto da tela (cada tela carrega o gravado e o edita antes de gravar). */
  readonly point = computed<SitePoint | null>(() => {
    const latitude = this.latitude();
    const longitude = this.longitude();
    return latitude !== null && longitude !== null ? { latitude, longitude } : null;
  });

  readonly stationList = computed<SiteMapStation[]>(() => {
    const own = this.stations();
    if (own) {
      return own;
    }
    // As estações do NER vinculado só valem no ponto dele: com o canteiro
    // movido (e ainda não gravado, quando o NER é recalculado), saem do mapa.
    const ner = this.data()?.ner;
    const site = this.point();
    if (!ner || !site || !samePoint(site, { latitude: Number(ner.latitude), longitude: Number(ner.longitude) })) {
      return [];
    }
    return ner.stations.map((station) => ({
      code: station.code,
      name: station.name,
      latitude: Number(station.latitude),
      longitude: Number(station.longitude),
      nere: Number(station.nere),
      distanceKm: Number(station.distance_km),
    }));
  });

  readonly places = computed<SiteMapPlace[]>(() => {
    const site = this.point();
    const stations: SiteMapPlace[] = this.stationList().map((station) => ({
      id: `station-${station.code}`,
      latitude: station.latitude,
      longitude: station.longitude,
      label: `${station.code} — ${station.name}`,
      detail: `NERE ${formatNumber(station.nere, 2)}`,
      kind: 'station',
      line: true,
    }));
    const origins = this.showOrigins() ? (this.data()?.origins ?? []) : [];
    const nearest = new Set(
      site
        ? origins
            .map((origin) => ({
              id: origin.id,
              km: straightKm(site, { latitude: Number(origin.latitude), longitude: Number(origin.longitude) }),
            }))
            .sort((a, b) => a.km - b.km)
            .slice(0, NEAREST_ORIGINS)
            .map((item) => item.id)
        : [],
    );
    const kinds = new Set(['refinaria', 'distribuidora']);
    return [
      ...stations,
      ...origins.map((origin) => ({
        id: `origin-${origin.id}`,
        latitude: Number(origin.latitude),
        longitude: Number(origin.longitude),
        label: origin.name,
        detail: [origin.kind, [origin.municipality, origin.uf].filter(Boolean).join('/')].filter(Boolean).join(' · '),
        kind: kinds.has(origin.kind) ? origin.kind : 'outra',
        line: nearest.has(origin.id),
      })),
    ];
  });

  /** Só as entradas da legenda que aparecem no mapa. */
  readonly legend = computed(() => {
    const kinds = new Set(this.places().map((place) => place.kind));
    return LEGEND.filter((item) => kinds.has(item.key));
  });
}
