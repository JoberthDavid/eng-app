import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { BdiGroupTotal, BdiRow } from '../../../../models/bdi.model';
import { formatNumber } from '../../../../core/format/format';
import { IconComponent } from '../../../../components/icon/icon.component';

/**
 * Tabela das parcelas do BDI: edição de cada parcela, totais por grupo e
 * total geral. Os percentuais sobre PV e CD vêm do budget-engine; o pai
 * recalcula quando a tabela avisa `changed`.
 */
@Component({
  selector: 'app-bdi-quota-table',
  imports: [IconComponent, FormsModule],
  templateUrl: './bdi-quota-table.component.html',
  styleUrl: './bdi-quota-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BdiQuotaTableComponent {
  readonly rows = input.required<BdiRow[]>();

  readonly editable = input(false);

  readonly saving = input(false);

  /** Descrição ou parâmetro mudou: o BDI precisa ser recalculado. */
  readonly changed = output<void>();

  /** Índice da parcela a remover. */
  readonly removed = output<number>();

  /**
   * Retorna os totais agrupados dinamicamente pelo
   * valor de row.group.
   *
   * Nenhum grupo é conhecido previamente pelo componente.
   */
  readonly groupTotals = computed((): BdiGroupTotal[] => {
    const totals = new Map<string, BdiGroupTotal>();

    for (const row of this.rows()) {
      const group = row.group?.trim();

      if (!group) {
        continue;
      }

      const existing = totals.get(group);

      if (existing) {
        existing.pvPercent += row.pvPercent;

        existing.cdPercent += row.cdPercent;

        continue;
      }

      totals.set(group, {
        group,
        pvPercent: row.pvPercent,
        cdPercent: row.cdPercent,
      });
    }

    return Array.from(totals.values());
  });

  /**
   * Total geral calculado diretamente sobre todas
   * as quotas.
   */
  readonly totalPv = computed(() =>
    this.rows().reduce((total, row) => total + row.pvPercent, 0),
  );

  readonly totalCd = computed(() =>
    this.rows().reduce((total, row) => total + row.cdPercent, 0),
  );

  formatNumber(value: number, digits = 2): string {
    return formatNumber(value, digits);
  }
}
