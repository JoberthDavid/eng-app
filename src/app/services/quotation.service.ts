import {
  Injectable,
  inject
} from '@angular/core';

import {
  HttpClient,
  HttpParams
} from '@angular/common/http';

import {
  Observable,
  forkJoin,
  map
} from 'rxjs';

import {
  integrationUrl
} from '../core/api/api-url';

import {
  ApiAdjustment,
  ApiBudgetQuotation,
  ApiIndexSeries,
  ApiBudgetQuotationList,
  ApiQuotation,
  ApiQuotationList,
  ApiQuotationTransport,
  ApiSicroComparison,
  ApiUnitConversion,
  ApiUnitMassList,
  BudgetQuotationList,
  AdjustmentView,
  BudgetQuotationRow,
  FreightView,
  IndexSeriesOption,
  QuotationInput,
  QuotationList,
  QuotationLocationOption,
  QuotationRow,
  QuotationStatus,
  SicroComparisonView,
  TransportVia,
  UnitConversionView,
  UnitMassSuggestion,
  ViaKm
} from '../models/quotation.models';

import {
  OccurrenceSupplier,
  SupplierLocation
} from '../models/occurrence.models';


const PT_BR = 'pt-BR';

const url = (operation: string): string =>
  integrationUrl('budget-engine', operation);


export const QUOTATION_STATUS_LABEL: Record<QuotationStatus, string> = {
  DRAFT: 'Rascunho',
  VALID: 'Válida',
  EXPIRED: 'Expirada',
  CANCELLED: 'Cancelada'
};


export function formatQuotationMoney(value: string): string {
  return new Intl.NumberFormat(PT_BR, {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4
  }).format(Number(value));
}


/** AAAA-MM-DD → DD/MM/AAAA. */
export function formatQuotationDate(value: string | null): string {
  if (!value) {
    return '—';
  }
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}


/** AAAA-MM-DD → MM/AAAA. */
function formatMonth(value: string): string {
  const [year, month] = value.split('-');
  return `${month}/${year}`;
}


function signedPercent(value: string): string {
  const number = Number(value);
  const text = Math.abs(number).toLocaleString(PT_BR, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return `${number > 0 ? '+' : number < 0 ? '−' : ''}${text}%`;
}


function signedMoney(value: string): string {
  const number = Number(value);
  const text = formatQuotationMoney(String(Math.abs(number)));
  return `${number > 0 ? '+' : number < 0 ? '−' : ''}${text}`;
}


function toComparison(value: ApiSicroComparison | null): SicroComparisonView | null {
  if (!value) {
    return null;
  }

  const percent = value.difference_percent;
  const number = percent === null ? null : Number(percent);

  return {
    reference: `${value.uf} · ${formatMonth(value.data_base)}`,
    price: formatQuotationMoney(value.unit_price),
    unit: value.unit,
    comparable: value.comparable,
    percent: percent === null ? '' : signedPercent(percent),
    difference: value.difference === null ? '' : signedMoney(value.difference),
    direction:
      number === null ? null : number > 0 ? 'above' : number < 0 ? 'below' : 'equal'
  };
}


function toConversion(value: ApiUnitConversion | null): UnitConversionView | null {
  if (!value) {
    return null;
  }
  const factor = Number(value.factor);
  return {
    factor: factor.toLocaleString(PT_BR, { minimumFractionDigits: 6, maximumFractionDigits: 6 }),
    equivalence: `1 ${value.to_unit} = ${factor.toLocaleString(PT_BR, { maximumFractionDigits: 6 })} ${value.from_unit}`,
    convertedPrice: formatQuotationMoney(value.converted_unit_price),
    toUnit: value.to_unit
  };
}


function formatIndex(value: string): string {
  return Number(value).toLocaleString(PT_BR, {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  });
}


function toAdjustment(value: ApiAdjustment | null): AdjustmentView | null {
  if (!value) {
    return null;
  }

  return {
    index: value.index_name,
    months: `${formatMonth(value.quotation_month)} → ${formatMonth(value.target_month)}`,
    indexes:
      value.quotation_index && value.target_index
        ? `${formatIndex(value.quotation_index)} → ${formatIndex(value.target_index)}`
        : '',
    factor: value.factor
      ? Number(value.factor).toLocaleString(PT_BR, { minimumFractionDigits: 6, maximumFractionDigits: 6 })
      : '',
    adjustedPrice: value.adjusted_unit_price ? formatQuotationMoney(value.adjusted_unit_price) : '',
    error: value.error ?? ''
  };
}


/** Série padrão das cotações (decisão do usuário), igual à do backend. */
export const DEFAULT_INDEX_NAME = 'IGP-DI';


function toRow(item: ApiQuotation): QuotationRow {
  const location = item.supplier_location;
  return {
    id: item.id,
    materialCode: item.material.code,
    materialDescription: item.material.description,
    supplier: item.supplier.name,
    location: `${location.name} (${location.municipality}/${location.state})`,
    quotedAt: formatQuotationDate(item.quoted_at),
    validUntil: formatQuotationDate(item.valid_until),
    expired: item.is_expired,
    price: formatQuotationMoney(item.unit_price),
    unit: item.unit,
    status: item.status,
    statusLabel: QUOTATION_STATUS_LABEL[item.status] ?? item.status,
    sourceDocument: item.source_document,
    notes: item.notes,
    inUse: item.in_use,
    indexName: item.adjustment_index?.name ?? '',
    conversion: toConversion(item.unit_conversion),
    adjustment: toAdjustment(item.adjustment),
    sicro: toComparison(item.sicro)
  };
}


export const VIAS: TransportVia[] = ['LN', 'RP', 'PV', 'FO'];

const ZERO_KM: ViaKm = { LN: '0', RP: '0', PV: '0', FO: '0' };


function kmText(value: string): string {
  return Number(value).toLocaleString(PT_BR, { maximumFractionDigits: 3 });
}


/** "PV 50 km · LN 10 km": as vias com distância. */
export function routeText(km: ViaKm): string {
  return VIAS.filter(via => Number(km[via]) > 0)
    .map(via => `${via} ${kmText(km[via])} km`)
    .join(' · ');
}


function toFreight(transport: ApiQuotationTransport | undefined, unit: string): FreightView {
  if (!transport) {
    return {
      destination: '', sourceLabel: '', route: '', costPerUnit: '', detail: '', delivered: '', error: '',
      km: { ...ZERO_KM }, suggestion: null
    };
  }
  const applied = transport.applied ?? { destination: transport.destination, km: transport.km };
  const suggestion = transport.suggestion;
  const lines = (transport.lines ?? []).map(line =>
    `${line.via} ${kmText(line.km)} km × ${formatQuotationMoney(line.unit_cost)}/t·km (${line.transport_code})`
  );
  if (transport.mass_per_unit && Number(transport.mass_per_unit) !== 1) {
    lines.push(`${kmText(transport.mass_per_unit)} t/${unit}`);
  }
  return {
    destination: applied.destination,
    sourceLabel: transport.source === 'QUOTATION'
      ? 'km da cotação'
      : transport.source === 'BUDGET' ? 'rota do orçamento' : '',
    route: routeText(applied.km),
    costPerUnit: transport.cost_per_unit ? formatQuotationMoney(transport.cost_per_unit) : '',
    detail: lines.join(' + '),
    delivered: transport.delivered_unit_price ? formatQuotationMoney(transport.delivered_unit_price) : '',
    error: transport.error ?? '',
    km: { ...transport.km },
    suggestion: suggestion
      ? {
          label: `${routeText(suggestion.km)}${suggestion.destination ? ` até ${suggestion.destination}` : ''}`,
          destination: suggestion.destination,
          km: { ...suggestion.km }
        }
      : null
  };
}


function toBudgetRow(item: ApiBudgetQuotation): BudgetQuotationRow {
  return {
    id: item.id,
    quotationId: item.quotation_id,
    materialCode: item.material_code,
    materialDescription: item.material_description,
    supplier: item.supplier_name,
    location: `${item.location_name} (${item.municipality}/${item.state})`,
    quotedAt: formatQuotationDate(item.quoted_at),
    price: formatQuotationMoney(item.unit_price),
    unit: item.unit,
    sourceDocument: item.source_document,
    notes: item.notes,
    indexName: item.adjustment_index?.name ?? '',
    conversion: toConversion(item.unit_conversion),
    adjustment: toAdjustment(item.adjustment),
    sicro: toComparison(item.sicro),
    freight: toFreight(item.transport, item.sicro?.unit ?? item.unit)
  };
}


export interface QuotationFilters {
  search?: string;
  status?: QuotationStatus | '';
  /** Comparação com o SICRO: as duas juntas. */
  uf?: string;
  dataBase?: string;
}


@Injectable({
  providedIn: 'root'
})
export class QuotationService {

  private readonly http = inject(HttpClient);


  /** Operação Manifold: listar-cotacoes. */
  list(filters: QuotationFilters = {}): Observable<QuotationList> {
    let params = new HttpParams();

    if (filters.search?.trim()) {
      params = params.set('search', filters.search.trim());
    }
    if (filters.status) {
      params = params.set('status', filters.status);
    }
    if (filters.uf && filters.dataBase) {
      params = params
        .set('compare_uf', filters.uf)
        .set('compare_data_base', filters.dataBase);
    }

    return this.http.get<ApiQuotationList>(url('listar-cotacoes'), { params }).pipe(
      map(response => ({
        reference: response.compare
          ? `${response.compare.uf} · ${formatMonth(response.compare.data_base)}`
          : '',
        sicroError: response.sicro_error ?? '',
        adjustmentError: response.adjustment_error ?? '',
        rows: response.results.map(toRow)
      }))
    );
  }


  /** Operação Manifold: criar-cotacao. */
  create(input: QuotationInput): Observable<QuotationRow> {
    return this.http.post<ApiQuotation>(url('criar-cotacao'), input).pipe(map(toRow));
  }


  /** Operação Manifold: atualizar-cotacao (status CANCELLED invalida). */
  setStatus(quotationId: number, status: QuotationStatus): Observable<QuotationRow> {
    return this.http.patch<ApiQuotation>(
      url('atualizar-cotacao'),
      { status },
      { params: new HttpParams().set('quotation_id', quotationId) }
    ).pipe(map(toRow));
  }


  /** Operação Manifold: excluir-cotacao. */
  delete(quotationId: number): Observable<void> {
    return this.http.delete<void>(
      url('excluir-cotacao'),
      { params: new HttpParams().set('quotation_id', quotationId) }
    );
  }


  /** Operação Manifold: listar-cotacoes-orcamento. */
  budgetQuotations(budgetId: number): Observable<BudgetQuotationList> {
    return this.http.get<ApiBudgetQuotationList>(
      url('listar-cotacoes-orcamento'),
      { params: new HttpParams().set('budget_id', budgetId) }
    ).pipe(
      map(response => ({
        budgetId: response.budget_id,
        finalized: response.budget_status === 'FINALIZED',
        uf: response.compare.uf,
        dataBase: response.compare.data_base,
        reference: `${response.compare.uf} · ${formatMonth(response.compare.data_base)}`,
        sicroError: response.sicro_error ?? '',
        adjustmentError: response.adjustment_error ?? '',
        transportError: response.transport_error ?? '',
        rows: response.results.map(toBudgetRow)
      }))
    );
  }


  /**
   * Operação Manifold: vincular-cotacao-orcamento. Em POST o gateway lê
   * também os parâmetros do caminho (budget_id) do corpo JSON.
   */
  addToBudget(budgetId: number, quotationId: number): Observable<unknown> {
    return this.http.post(
      url('vincular-cotacao-orcamento'),
      { budget_id: budgetId, quotation_id: quotationId }
    );
  }


  /**
   * Operação Manifold: atualizar-frete-cotacao-orcamento. Destino e km por
   * via da cotação no orçamento (UC 8b); km zerados voltam à rota do
   * orçamento.
   */
  updateFreight(budgetId: number, linkId: number, destination: string, km: ViaKm): Observable<unknown> {
    return this.http.patch(
      url('atualizar-frete-cotacao-orcamento'),
      { destination, km },
      { params: new HttpParams().set('budget_id', budgetId).set('link_id', linkId) }
    );
  }


  /** Operação Manifold: desvincular-cotacao-orcamento. */
  removeFromBudget(budgetId: number, linkId: number): Observable<void> {
    return this.http.delete<void>(
      url('desvincular-cotacao-orcamento'),
      { params: new HttpParams().set('budget_id', budgetId).set('link_id', linkId) }
    );
  }


  /**
   * Séries dos índices de reajustamento em vigor, para o formulário
   * (operação listar-indices-reajustamento, no pricebook-engine). A
   * padrão (IGP-DI) vem primeiro.
   */
  indexOptions(): Observable<IndexSeriesOption[]> {
    return this.http.get<ApiIndexSeries[] | { results: ApiIndexSeries[] }>(
      integrationUrl('pricebook-engine', 'listar-indices-reajustamento'),
      { params: new HttpParams().set('active', 'true').set('limit', '500') }
    ).pipe(
      map(body => (Array.isArray(body) ? body : body.results)),
      map(series =>
        series
          .map(item => ({
            id: item.id,
            label: `${item.name} (${formatMonth(item.base_date)} = 100)`,
            isDefault: item.name === DEFAULT_INDEX_NAME
          }))
          .sort((a, b) =>
            Number(b.isDefault) - Number(a.isDefault) || a.label.localeCompare(b.label, PT_BR)
          )
      )
    );
  }


  /**
   * Massa (t) por unidade do material no SICRO, tirada dos analíticos
   * (operação buscar-massas-unitarias). Nulo quando o material nunca é
   * transportado nas composições.
   */
  unitMass(code: string, dataBase = ''): Observable<UnitMassSuggestion | null> {
    let params = new HttpParams().set('code__in', code);
    if (dataBase) {
      params = params.set('data_base', dataBase);
    }

    return this.http.get<ApiUnitMassList>(
      integrationUrl('pricebook-engine', 'buscar-massas-unitarias'),
      { params }
    ).pipe(
      map(body => {
        const item = body.results.find(result => result.code === code);
        if (!item) {
          return null;
        }
        return {
          code: item.code,
          unit: item.unit,
          tonsPerUnit: Number(item.mass_per_unit),
          consistent: item.consistent,
          compositions: item.precise,
          agreeing: item.agreeing,
          source: `analítico SICRO ${formatMonth(item.data_base)}`,
          substituted: item.substituted
        };
      })
    );
  }


  /** Locais de fornecimento com o nome do fornecedor (listar-locais e listar-fornecedores). */
  locationOptions(): Observable<QuotationLocationOption[]> {
    return forkJoin({
      locations: this.http.get<SupplierLocation[]>(url('listar-locais')),
      suppliers: this.http.get<OccurrenceSupplier[]>(url('listar-fornecedores'))
    }).pipe(
      map(({ locations, suppliers }) => {
        const names = new Map(
          suppliers.map(supplier => [supplier.id, supplier.trade_name || supplier.legal_name])
        );
        return locations
          .filter(location => location.active)
          .map(location => ({
            id: location.id,
            label:
              `${names.get(location.supplier) ?? 'Fornecedor ' + location.supplier} — ` +
              `${location.name} (${location.municipality}/${location.state})`
          }))
          .sort((a, b) => a.label.localeCompare(b.label, PT_BR));
      })
    );
  }
}
