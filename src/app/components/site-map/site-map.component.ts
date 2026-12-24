import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import * as L from 'leaflet';

import { formatNumber } from '../../core/format/format';

/** Ponto marcado no mapa além do canteiro (refinaria, distribuidora, estação…). */
export interface SiteMapPlace {
  id: string | number;
  latitude: number;
  longitude: number;
  /** Texto do tooltip (primeira linha em negrito). */
  label: string;
  detail?: string;
  /** Chave de cor da legenda (SiteMapLegend.key). */
  kind: string;
  /** Liga o ponto ao canteiro com uma linha tracejada. */
  line?: boolean;
}

export interface SiteMapLegend {
  key: string;
  label: string;
  color: string;
}

export interface SitePoint {
  latitude: number;
  longitude: number;
}

/** Distância em linha reta (haversine, raio de 6.371 km), como no budget-engine. */
export function straightKm(a: SitePoint, b: SitePoint): number {
  const rad = (value: number) => (value * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

const SITE_COLOR = '#18212b';
const LINE_COLOR = '#667085';

/**
 * Mapa do ponto do canteiro de obras do orçamento (o mesmo ponto no
 * canteiro, nos materiais asfálticos e no NER). Clicar no mapa, se
 * `editable`, escolhe o ponto (`pointChange`); os demais pontos (`places`)
 * só são mostrados.
 */
@Component({
  selector: 'app-site-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #host class="site-map" [attr.data-testid]="testId()" role="application"
      [attr.aria-label]="editable() ? 'Mapa: clique para marcar o canteiro de obras' : 'Mapa do canteiro de obras'"></div>
    <ul class="site-map-legend">
      <li><span class="swatch site"></span>Canteiro de obras</li>
      @for (item of legend(); track item.key) {
        <li><span class="swatch" [style.background]="item.color"></span>{{ item.label }}</li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; }
    .site-map {
      height: 420px;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md, 8px);
      overflow: hidden;
      cursor: crosshair;
    }
    .site-map-legend {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-5);
      margin: var(--space-2) 0 0;
      padding: 0;
      list-style: none;
      color: var(--color-text-muted);
      font-size: 0.85rem;
    }
    .site-map-legend li { display: inline-flex; align-items: center; gap: var(--space-2); }
    .swatch { width: 12px; height: 12px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px #98a2b3; }
    .swatch.site { background: #fff; box-shadow: 0 0 0 3px ${SITE_COLOR}; width: 10px; height: 10px; }
  `,
})
export class SiteMapComponent implements AfterViewInit, OnDestroy {
  readonly latitude = input<number | null>(null);
  readonly longitude = input<number | null>(null);
  readonly places = input<SiteMapPlace[]>([]);
  readonly legend = input<SiteMapLegend[]>([]);
  readonly editable = input(false);
  readonly testId = input('site-map');
  readonly pointChange = output<SitePoint>();

  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('host');
  private map?: L.Map;
  private layer?: L.LayerGroup;
  private resizeObserver?: ResizeObserver;
  private fitted = '';

  constructor() {
    effect(() => {
      // Lê os sinais para redesenhar quando mudam.
      this.draw(this.latitude(), this.longitude(), this.places(), this.legend());
    });
  }

  ngAfterViewInit(): void {
    const element = this.host().nativeElement;
    this.map = L.map(element, { center: [-15.7801, -47.9292], zoom: 4, scrollWheelZoom: false });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(this.map);
    this.layer = L.layerGroup().addTo(this.map);
    this.map.on('click', (event: L.LeafletMouseEvent) => {
      if (!this.editable()) {
        return;
      }
      this.pointChange.emit({
        latitude: Number(event.latlng.lat.toFixed(6)),
        longitude: Number(event.latlng.lng.toFixed(6)),
      });
    });
    this.resizeObserver = new ResizeObserver(() => {
      this.map?.invalidateSize();
      // Enquadrado com o mapa ainda sem tamanho (aba ou bloco que abre depois): enquadra de novo.
      if (!this.fitted) {
        this.draw(this.latitude(), this.longitude(), this.places(), this.legend());
      }
    });
    this.resizeObserver.observe(element);
    this.draw(this.latitude(), this.longitude(), this.places(), this.legend());
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.map?.remove();
  }

  private draw(latitude: number | null, longitude: number | null, places: SiteMapPlace[], legend: SiteMapLegend[]): void {
    if (!this.map || !this.layer) {
      return;
    }
    this.layer.clearLayers();
    const colors = new Map(legend.map((item) => [item.key, item.color]));
    const site = latitude !== null && longitude !== null && Number.isFinite(latitude) && Number.isFinite(longitude)
      ? ([latitude, longitude] as L.LatLngTuple)
      : null;

    if (site) {
      for (const place of places.filter((item) => item.line)) {
        L.polyline([site, [place.latitude, place.longitude]], {
          color: LINE_COLOR, weight: 1.5, dashArray: '6 6', opacity: 0.8, interactive: false,
        }).addTo(this.layer);
      }
    }
    for (const place of places) {
      const distance = site ? straightKm({ latitude: site[0], longitude: site[1] }, place) : null;
      L.circleMarker([place.latitude, place.longitude], {
        radius: place.line ? 8 : 6,
        weight: 2,
        color: '#ffffff',
        fillColor: colors.get(place.kind) ?? LINE_COLOR,
        fillOpacity: 1,
      })
        .bindTooltip(
          `<strong>${escape(place.label)}</strong>` +
            (place.detail ? `<br>${escape(place.detail)}` : '') +
            (distance !== null ? `<br>${formatNumber(distance, 1)} km em linha reta do canteiro` : ''),
          { direction: 'top' },
        )
        .addTo(this.layer);
    }
    if (site) {
      L.circleMarker(site, { radius: 9, weight: 3, color: SITE_COLOR, fillColor: '#ffffff', fillOpacity: 1 })
        .bindTooltip(
          `<strong>Canteiro de obras</strong><br>${formatNumber(site[0], 6)}, ${formatNumber(site[1], 6)}`,
          { direction: 'top' },
        )
        .addTo(this.layer);
    }
    this.fit(site, places);
  }

  /**
   * Enquadra o canteiro e os pontos ligados a ele (ou todos) na primeira
   * vez e quando a lista de pontos muda; marcar o canteiro não move o mapa.
   */
  private fit(site: L.LatLngTuple | null, places: SiteMapPlace[]): void {
    const key = places.map((item) => item.id).join('|') + (site ? '' : '|sem canteiro');
    if (key === this.fitted || (!site && !places.length)) {
      return;
    }
    const size = this.map!.getSize();
    if (!size.x || !size.y) {
      this.fitted = '';
      return;
    }
    this.fitted = key;
    const linked = places.filter((item) => item.line);
    const points: L.LatLngTuple[] = [
      ...(site ? [site] : []),
      ...(site && linked.length ? linked : places).map((item) => [item.latitude, item.longitude] as L.LatLngTuple),
    ];
    if (points.length === 1) {
      this.map!.setView(points[0], 10, { animate: false });
    } else {
      this.map!.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 10, animate: false });
    }
  }
}

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
