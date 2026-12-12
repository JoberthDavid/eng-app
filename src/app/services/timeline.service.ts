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
  map,
  of,
  throwError
} from 'rxjs';

import {
  ApiBudgetSchedule
} from '../core/integrations/budget/budget-api.models';

import {
  BudgetApiService
} from '../core/integrations/budget/budget-api.service';

import {
  TimelineConfiguration,
  TimelineData
} from '../models/timeline.models';


const PT_BR = 'pt-BR';

const ISSUE_ORDER: Record<string, number> = { CRITICAL: 0, WARNING: 1 };


export function formatTimelineMoney(value: string): string {
  return new Intl.NumberFormat(PT_BR, {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number(value));
}


export function formatTimelinePercent(value: number): string {
  return `${value.toLocaleString(PT_BR, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}%`;
}


/** "2027-01-01" → "01/2027" */
function monthYear(value: string): string {
  const [year, month] = value.split('-');
  return year && month ? `${month}/${year}` : value;
}


function formatQuantity(value: string): string {
  return Number(value).toLocaleString(PT_BR, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4
  });
}


/** Percentual enviado ao backend: até 4 casas, ponto decimal. */
function percentText(value: number): string {
  return (Math.round(value * 10_000) / 10_000).toString();
}


export function toTimelineData(response: ApiBudgetSchedule): TimelineData {
  const schedule = response.schedule;

  const issues = [...response.issues]
    .sort((a, b) =>
      (ISSUE_ORDER[a.severity] ?? 9) - (ISSUE_ORDER[b.severity] ?? 9)
    )
    .map(issue => ({ severity: issue.severity, message: issue.message }));

  return {
    budgetId: response.budget_id,
    status: response.budget_status,
    monetaryBaseDate: monthYear(response.monetary_base_date),
    issues,
    schedule: schedule
      ? {
          durationMonths: schedule.duration_months,
          startMonth: schedule.start_month.slice(0, 7),
          startLabel: monthYear(schedule.start_month),
          months: schedule.months.map(month => ({
            number: month.number,
            label: month.label,
            year: month.date.slice(0, 4)
          })),
          rows: schedule.services.map(service => ({
            serviceId: service.service_id,
            code: service.code,
            description: service.description,
            unit: service.unit,
            quantity: formatQuantity(service.quantity),
            totalValue: service.total_value === null
              ? null
              : formatTimelineMoney(service.total_value),
            percentages: service.percentages.map(Number),
            values: service.values?.map(formatTimelineMoney) ?? null,
            defaultDistribution: service.default_distribution
          })),
          totals: schedule.totals
            ? {
                totalValue: formatTimelineMoney(schedule.totals.total_value),
                monthlyAverage: formatTimelineMoney(schedule.totals.monthly_average),
                monthlyValues: schedule.totals.monthly_values.map(formatTimelineMoney),
                monthlyPercentages: schedule.totals.monthly_percentages.map(Number),
                accumulatedValues: schedule.totals.accumulated_values.map(formatTimelineMoney),
                accumulatedPercentages: schedule.totals.accumulated_percentages.map(Number)
              }
            : null
        }
      : null
  };
}


@Injectable({
  providedIn: 'root'
})
export class TimelineService {

  private readonly budgetApi = inject(BudgetApiService);


  /** Orçamento inexistente devolve null. */
  getTimeline(budgetId: string): Observable<TimelineData | null> {
    const id = Number(budgetId);

    if (!Number.isInteger(id) || id <= 0) {
      return of(null);
    }

    return this.budgetApi.getSchedule(id).pipe(
      map(toTimelineData),
      catchError(error => {
        if (error instanceof HttpErrorResponse && error.status === 404) {
          return of(null);
        }
        return throwError(() => error);
      })
    );
  }


  /**
   * Grava prazo e início. Com `distributions`, grava também os percentuais
   * (um por mês, por serviço); sem eles, o backend mantém a distribuição
   * de cada serviço se o prazo não mudou, ou aplica a uniforme.
   */
  saveTimeline(
    budgetId: number,
    configuration: TimelineConfiguration,
    distributions?: { serviceId: number; percentages: number[] }[]
  ): Observable<TimelineData> {
    return this.budgetApi.saveSchedule(budgetId, {
      duration_months: configuration.durationMonths,
      start_month: configuration.startMonth,
      ...(distributions
        ? {
            distributions: distributions.map(item => ({
              service_id: item.serviceId,
              percentages: item.percentages.map(percentText)
            }))
          }
        : {})
    }).pipe(map(toTimelineData));
  }


  deleteTimeline(budgetId: number): Observable<void> {
    return this.budgetApi.deleteSchedule(budgetId);
  }
}
