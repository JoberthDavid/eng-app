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
  TimelineData,
  TimelineTarget
} from '../models/timeline.models';
import { formatDate, formatMoney, formatMonthYear, formatNumber, formatPercent } from '../core/format/format';



const ISSUE_ORDER: Record<string, number> = { CRITICAL: 0, WARNING: 1 };


export function formatTimelineMoney(value: string): string {
  return formatMoney(value);
}


export function formatTimelinePercent(value: number): string {
  return formatPercent(value);
}


/** "2027-01-01" → "01/2027" */
function monthYear(value: string): string {
  return formatMonthYear(value);
}


function formatQuantity(value: string): string {
  return formatNumber(value, 0, 4);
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
    .map(issue => ({ severity: issue.severity, message: issue.message }))
    // Na soma dos planos (UC12), o mesmo aviso vem uma vez por plano.
    .filter((issue, index, all) => all.findIndex(other => other.message === issue.message) === index);

  return {
    budgetId: response.budget_id,
    status: response.budget_status,
    monetaryBaseDate: monthYear(response.monetary_base_date),
    issues,
    plan: response.plan_id
      ? {
          id: response.plan_id,
          name: response.plan_name ?? '',
          period: `${formatDate(response.plan_start_date)} a ${formatDate(response.plan_end_date)}`
        }
      : null,
    aggregated: response.aggregated ?? false,
    plansCalendar: response.plans_calendar ?? false,
    plans: (response.plans ?? []).map(plan => ({
      id: plan.plan_id,
      name: plan.name,
      startLabel: plan.start_month ? monthYear(plan.start_month) : null,
      durationMonths: plan.duration_months,
      totalValue: plan.total_value === null ? null : formatTimelineMoney(plan.total_value)
    })),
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


  /** Orçamento (ou plano) inexistente devolve null. */
  getTimeline(budgetId: string, planId?: string | null): Observable<TimelineData | null> {
    const id = Number(planId ?? budgetId);

    if (!Number.isInteger(id) || id <= 0) {
      return of(null);
    }

    const request = planId ? this.budgetApi.getWorkPlanSchedule(id) : this.budgetApi.getSchedule(id);

    return request.pipe(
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
    target: TimelineTarget,
    configuration: TimelineConfiguration,
    distributions?: { serviceId: number; percentages: number[] }[]
  ): Observable<TimelineData> {
    const input = {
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
    };
    const request = target.planId
      ? this.budgetApi.saveWorkPlanSchedule(target.planId, input)
      : this.budgetApi.saveSchedule(target.budgetId, input);
    return request.pipe(map(toTimelineData));
  }


  deleteTimeline(target: TimelineTarget): Observable<void> {
    return target.planId
      ? this.budgetApi.deleteWorkPlanSchedule(target.planId)
      : this.budgetApi.deleteSchedule(target.budgetId);
  }
}
