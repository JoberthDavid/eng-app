import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { formatNumber, formatPercent } from '../../../../core/format/format';

/** Indicadores do BDI calculado: BDI sobre PV, sobre CD e PV/CD. */
@Component({
  selector: 'app-bdi-result',
  templateUrl: './bdi-result.component.html',
  styleUrl: './bdi-result.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BdiResultComponent {
  readonly bdiOverPv = input(0);

  readonly bdiOverCd = input(0);

  readonly pvOverCd = input(1);

  readonly busy = input(false);

  readonly formatNumber = formatNumber;

  readonly formatPercent = formatPercent;
}
