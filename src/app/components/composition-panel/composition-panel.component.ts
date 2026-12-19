import { Component, Input, ChangeDetectionStrategy } from '@angular/core';

import { DecimalPipe, registerLocaleData } from '@angular/common';
import { RouterLink } from '@angular/router';

import localePt from '@angular/common/locales/pt';

registerLocaleData(localePt);

import { CompositionCatalogItem } from '../../models/budget.model';

import {
  CompositionCalculationDetailResponse,
  CompositionSectionTotals,
} from '../../core/integrations/composition/composition.models';

import { CompositionCatalogData } from '../../services/composition-catalog.service';
import { ApiCompositionTransport } from '../../core/integrations/budget/budget-api.models';

import { formatPercent } from '../../core/format/format';

@Component({
  selector: 'app-composition-panel',
  imports: [DecimalPipe, RouterLink],
  templateUrl: './composition-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './composition-panel.component.scss',
})
export class CompositionPanelComponent {
  @Input()
  composition: CompositionCatalogItem | null = null;

  @Input() compositionCatalog: CompositionCatalogData | null = null;

  /** UC-19: códigos de itens e composições próprios (selo "Próprio"). */
  @Input() ownCodes: ReadonlySet<string> = new Set<string>();

  @Input()
  calculation: CompositionCalculationDetailResponse | null = null;

  @Input()
  sectionTotals: CompositionSectionTotals | null = null;

  @Input()
  scrollable = false;

  /**
   * Repete o código e a descrição no topo do painel. A tela da composição
   * desliga para a principal, que já tem o título no cabeçalho da página.
   */
  @Input()
  showTitle = true;

  /** Data-base dos preços do orçamento (a do cálculo é a da estrutura). */
  @Input()
  monetaryBaseDate: string | null = null;

  /**
   * Transporte da composição no orçamento (UC10, seção F do SICRO): vem
   * depois dos tempos fixos. null fora de um orçamento ou sem transporte.
   */
  @Input()
  transport: ApiCompositionTransport | null = null;

  @Input()
  transportError: string | null = null;

  /** Custo unitário com o transporte embutido (modo EMBEDDED). */
  @Input()
  unitCostWithTransport: number | null = null;

  /** Orçamento, para o link "Informar as distâncias". */
  @Input()
  budgetId: string | null = null;

  get hasLinesWithoutRoute(): boolean {
    return !!this.transport?.lines.some((line) => !line.has_route);
  }

  /** Custo do FIT (UC9) por unidade; null quando o FIT não entrou. */
  get fitCost(): string | null {
    const costs = this.calculation?.costs;
    return costs && Number(costs.fit_percentage) > 0 ? costs.fit_cost : null;
  }

  get fitPercent(): string {
    return formatPercent(Number(this.calculation?.costs?.fit_percentage ?? 0) * 100);
  }

  /**
   * Código e descrição. A composição do orçamento nem sempre traz a
   * descrição (vem o próprio código); aí vale a do catálogo do pricebook.
   */
  get title(): string {
    if (!this.composition) {
      return '';
    }

    const own = this.composition.description?.trim();
    const description =
      own && own !== this.composition.code
        ? own
        : this.compositionCatalog?.description?.trim();

    return description
      ? `${this.composition.code} - ${description}`
      : this.composition.code;
  }

  formatMonthYear(value: string | null | undefined): string {
    if (!value?.trim()) {
      return '—';
    }

    const date = value.trim();
    const isoMatch = /^(\d{4})-(\d{2})-\d{2}(?:$|T)/.exec(date);
    const brazilianMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date);
    const monthYearMatch = /^(\d{2})\/(\d{4})$/.exec(date);

    const month = isoMatch
      ? isoMatch[2]
      : brazilianMatch
        ? brazilianMatch[2]
        : monthYearMatch?.[1];

    const year = isoMatch
      ? isoMatch[1]
      : brazilianMatch
        ? brazilianMatch[3]
        : monthYearMatch?.[2];

    const monthNames = [
      'jan',
      'fev',
      'mar',
      'abr',
      'mai',
      'jun',
      'jul',
      'ago',
      'set',
      'out',
      'nov',
      'dez',
    ];
    const monthIndex = Number(month) - 1;

    if (
      year &&
      Number.isInteger(monthIndex) &&
      monthIndex >= 0 &&
      monthIndex < monthNames.length
    ) {
      return `${monthNames[monthIndex]}/${year}`;
    }

    return '—';
  }

  getCalculatedEquipments() {
    return this.calculation?.detail.equipment ?? [];
  }

  getCalculatedLabor() {
    return this.calculation?.detail.labor ?? [];
  }

  getCalculatedMaterials() {
    return this.calculation?.detail.materials ?? [];
  }

  getCalculatedAuxiliaryCompositions() {
    return (
      this.calculation?.detail.composition_references.filter(
        (reference) => reference.group === 'AX',
      ) ?? []
    );
  }

  getCalculatedFixedTimeCompositions() {
    return (
      this.calculation?.detail.composition_references.filter(
        (reference) => reference.group === 'TF',
      ) ?? []
    );
  }

  getEquipments() {
    return (
      this.composition?.inputs.filter((input) => input.inputGroup === 'EQ') ??
      []
    );
  }

  getLabor() {
    return (
      this.composition?.inputs.filter((input) => input.inputGroup === 'MO') ??
      []
    );
  }

  getMaterials() {
    return (
      this.composition?.inputs.filter((input) => input.inputGroup === 'MA') ??
      []
    );
  }

  getAuxiliaryCompositions() {
    return this.composition?.auxiliaryCompositions ?? [];
  }

  getFixedTimeCompositions() {
    return this.composition?.fixedTimeCompositions ?? [];
  }
}
