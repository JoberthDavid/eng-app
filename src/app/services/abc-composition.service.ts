import {
  Injectable,
  inject
} from '@angular/core';


import {
  HttpErrorResponse
} from '@angular/common/http';

import {
  Observable,
  catchError,
  forkJoin,
  map,
  of,
  switchMap,
  throwError
} from 'rxjs';

import {
  ApiAbcCompositions,
  ApiAbcInputGroup,
  ApiAbcInputs
} from '../core/integrations/budget/budget-api.models';

import {
  BudgetApiService
} from '../core/integrations/budget/budget-api.service';

import {
  AbcClass,
  AbcCompositionLoad,
  AbcInputGroup,
  AbcInputGroupResult,
  AbcInputsLoad
} from '../models/abc.models';


import {
  CompositionCatalogData,
  CompositionCatalogService
} from './composition-catalog.service';
import { formatMoney, formatMonthYear, formatNumber, formatPercent } from '../core/format/format';



const ISSUE_ORDER: Record<string, number> = { CRITICAL: 0, WARNING: 1 };


export function formatAbcMoney(value: string): string {
  return formatMoney(value);
}


export function formatAbcPercent(value: string): string {
  return formatPercent(value);
}


function formatQuantity(value: string): string {
  return formatNumber(value, 0, 4);
}


function formatDate(value: string): string {
  return formatMonthYear(value);
}


function formatLimit(value: string): string {
  return formatNumber(value, 0, 2);
}


@Injectable({
  providedIn: 'root'
})
export class AbcCompositionService {

  private readonly budgetApi = inject(BudgetApiService);

  private readonly catalog = inject(CompositionCatalogService);


  /**
   * Curva ABC calculada no budget-engine. A descrição e a unidade das
   * composições vêm do pricebook; se ele falhar, a tela mostra o código.
   * Orçamento inexistente devolve null.
   */
  getByBudgetId(
    budgetId: string
  ): Observable<AbcCompositionLoad | null> {

    const id = Number(budgetId);

    if (!Number.isInteger(id) || id <= 0) {
      return of(null);
    }

    return this.budgetApi.abcCompositions(id).pipe(
      switchMap(response =>
        this.describe(response).pipe(
          map(catalog => toLoad(budgetId, response, catalog))
        )
      ),
      catchError(error => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          return of(null);
        }
        return throwError(() => error);
      })
    );
  }


  private describe(
    response: ApiAbcCompositions
  ): Observable<Map<string, CompositionCatalogData>> {
    return forkJoin([
      this.describeSicro(response),
      this.describeOwn(response)
    ]).pipe(
      map(([sicro, own]) => {
        for (const [code, data] of own) {
          if (!sicro.has(code)) {
            sicro.set(code, data);
          }
        }
        return sicro;
      })
    );
  }


  /**
   * UC-19: composição própria (código fora do padrão SICRO de 7 dígitos)
   * tem descrição e unidade no cadastro de itens próprios do projeto.
   */
  private describeOwn(
    response: ApiAbcCompositions
  ): Observable<Map<string, CompositionCatalogData>> {

    const hasOwn = (response.curve?.items ?? []).some(item => !/^\d{7}$/.test(item.composition_id));

    if (!hasOwn) {
      return of(new Map());
    }

    return this.budgetApi.getBudget(response.budget_id).pipe(
      switchMap(budget => this.budgetApi.listOwnItems({ projectId: budget.project_id, kind: 'CO' })),
      map(list => new Map(
        list.results.map(item => [
          item.code,
          { id: item.id, code: item.code, description: item.description, unit: item.unit, fic: 0, production: 0 }
        ] as [string, CompositionCatalogData])
      )),
      catchError(() => of(new Map<string, CompositionCatalogData>()))
    );
  }


  private describeSicro(
    response: ApiAbcCompositions
  ): Observable<Map<string, CompositionCatalogData>> {

    const byDate = new Map<string, string[]>();

    for (const item of response.curve?.items ?? []) {
      const codes = byDate.get(item.reference_base_date) ?? [];
      codes.push(item.composition_id);
      byDate.set(item.reference_base_date, codes);
    }

    if (!byDate.size) {
      return of(new Map());
    }

    return forkJoin(
      [...byDate].map(([date, codes]) =>
        this.catalog.getCompositionsByCodes(codes, date).pipe(
          catchError(() => of([] as CompositionCatalogData[]))
        )
      )
    ).pipe(
      map(lists => {
        const catalog = new Map<string, CompositionCatalogData>();
        for (const data of lists.flat()) {
          if (!catalog.has(data.code)) {
            catalog.set(data.code, data);
          }
        }
        return catalog;
      })
    );
  }
}


function toLoad(
  budgetId: string,
  response: ApiAbcCompositions,
  catalog: Map<string, CompositionCatalogData>
): AbcCompositionLoad {

  const issues = [...response.issues]
    .sort((a, b) => (ISSUE_ORDER[a.severity] ?? 2) - (ISSUE_ORDER[b.severity] ?? 2))
    .map(issue => issue.message);

  const curve = response.curve;

  if (!curve) {
    return { result: null, issues };
  }

  const classOf = (classification: AbcClass) =>
    curve.classes.find(item => item.classification === classification);

  return {
    issues,
    result: {
      budgetId,
      referenceDate: formatDate(response.monetary_base_date),
      totalCost: formatAbcMoney(curve.total_cost),
      compositionCount: String(curve.composition_count),
      classACount: String(classOf('A')?.count ?? 0),
      classBCount: String(classOf('B')?.count ?? 0),
      classCCount: String(classOf('C')?.count ?? 0),
      classAParticipation: formatAbcPercent(classOf('A')?.participation ?? '0'),
      classBParticipation: formatAbcPercent(classOf('B')?.participation ?? '0'),
      classCParticipation: formatAbcPercent(classOf('C')?.participation ?? '0'),
      aLimit: Number(curve.a_limit),
      bLimit: Number(curve.b_limit),
      limits:
        `A até ${formatLimit(curve.a_limit)}%, ` +
        `B até ${formatLimit(curve.b_limit)}% do custo acumulado`,
      items: curve.items.map(item => {
        const data = catalog.get(item.composition_id);
        return {
          order: item.order,
          code: item.composition_id,
          description: data?.description ?? item.composition_id,
          unit: data?.unit ?? '—',
          referenceDate: formatDate(item.reference_base_date),
          quantity: formatQuantity(item.quantity),
          unitCost: formatAbcMoney(item.unit_cost),
          totalCost: formatAbcMoney(item.total_cost),
          totalPrice: formatAbcMoney(item.total_price),
          participation: formatAbcPercent(item.participation),
          accumulatedParticipation: formatAbcPercent(item.accumulated_participation),
          classification: item.classification,
          services: item.service_codes.join(', '),
          participationValue: Number(item.participation),
          accumulatedValue: Number(item.accumulated_participation)
        };
      })
    }
  };
}


function optionalMoney(value: string | null): string {
  return value === null ? '—' : formatAbcMoney(value);
}


function optionalQuantity(value: string | null): string {
  return value === null ? '—' : formatQuantity(value);
}


function toInputsLoad(response: ApiAbcInputs): AbcInputsLoad {

  const issues = [...response.issues]
    .sort((a, b) => (ISSUE_ORDER[a.severity] ?? 2) - (ISSUE_ORDER[b.severity] ?? 2))
    .map(issue => issue.message);

  const curve = response.curve;

  if (!curve) {
    return { result: null, issues, cache: response.cache ?? null };
  }

  const toGroup = (group: ApiAbcInputGroup): AbcInputGroupResult => {
    const classOf = (classification: AbcClass) =>
      group.classes.find(item => item.classification === classification);

    return {
      group: group.group,
      summary: {
        totalCost: formatAbcMoney(group.total_cost),
        itemCount: String(group.input_count),
        classACount: String(classOf('A')?.count ?? 0),
        classBCount: String(classOf('B')?.count ?? 0),
        classCCount: String(classOf('C')?.count ?? 0),
        classAParticipation: formatAbcPercent(classOf('A')?.participation ?? '0'),
        classBParticipation: formatAbcPercent(classOf('B')?.participation ?? '0'),
        classCParticipation: formatAbcPercent(classOf('C')?.participation ?? '0')
      },
      items: group.items.map(item => ({
        order: item.order,
        code: item.code,
        description: item.description,
        unit: item.unit,
        quantity: formatQuantity(item.quantity),
        unitPrice: optionalMoney(item.unit_price),
        productiveQuantity: optionalQuantity(item.productive_quantity),
        unproductiveQuantity: optionalQuantity(item.unproductive_quantity),
        productivePrice: optionalMoney(item.productive_price),
        unproductivePrice: optionalMoney(item.unproductive_price),
        totalCost: formatAbcMoney(item.total_cost),
        participation: formatAbcPercent(item.participation),
        accumulatedParticipation: formatAbcPercent(item.accumulated_participation),
        classification: item.classification,
        compositions: item.composition_codes.join(', '),
        participationValue: Number(item.participation),
        accumulatedValue: Number(item.accumulated_participation)
      }))
    };
  };

  const empty = (group: AbcInputGroup): ApiAbcInputGroup => ({
    group,
    total_cost: '0.00',
    input_count: 0,
    classes: [],
    items: []
  });

  const byGroup = (group: AbcInputGroup) =>
    toGroup(curve.groups.find(item => item.group === group) ?? empty(group));

  return {
    issues,
    cache: response.cache ?? null,
    result: {
      referenceDate: formatDate(response.monetary_base_date),
      aLimit: Number(curve.a_limit),
      bLimit: Number(curve.b_limit),
      limits:
        `A até ${formatLimit(curve.a_limit)}%, ` +
        `B até ${formatLimit(curve.b_limit)}% do custo acumulado`,
      compositionsCost: formatAbcMoney(curve.compositions_cost),
      inputsCost: formatAbcMoney(curve.inputs_cost),
      ficCost: formatAbcMoney(curve.fic_cost),
      rounding: formatAbcMoney(curve.rounding),
      roundingByComposition: (curve.rounding_by_composition ?? []).map((item) => ({
        code: item.composition_id,
        value: formatAbcMoney(item.value)
      })),
      groups: {
        MA: byGroup('MA'),
        MO: byGroup('MO'),
        EQ: byGroup('EQ')
      }
    }
  };
}


@Injectable({
  providedIn: 'root'
})
export class AbcService {

  private readonly budgetApi = inject(BudgetApiService);

  private readonly compositionService = inject(AbcCompositionService);


  /** Curva das composições (UC3). */
  getCompositions(budgetId: string): Observable<AbcCompositionLoad | null> {
    return this.compositionService.getByBudgetId(budgetId);
  }


  /**
   * Curvas dos insumos (UC7): os três grupos numa só chamada, porque a
   * explosão de todas as composições serve às três abas. Orçamento
   * inexistente devolve null. Com refresh, o budget-engine recalcula todas
   * as composições em vez de ler o cache.
   */
  getInputs(budgetId: string, refresh = false): Observable<AbcInputsLoad | null> {
    const id = Number(budgetId);

    if (!Number.isInteger(id) || id <= 0) {
      return of(null);
    }

    return this.budgetApi.abcInputs(id, refresh).pipe(
      map(toInputsLoad),
      catchError(error => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          return of(null);
        }
        return throwError(() => error);
      })
    );
  }
}
