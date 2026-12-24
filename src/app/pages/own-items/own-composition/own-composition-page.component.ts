import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { formatNumber, normalizeDecimal } from '../../../core/format/format';
import {
  ApiOwnCompositionStructure,
  ApiOwnItem,
  ApiStructureGroup,
} from '../../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../../core/integrations/budget/budget-api.service';
import { refreshView } from '../../../core/view/refresh-view';
import {
  STRUCTURE_GROUP_LABELS,
  STRUCTURE_GROUPS,
  groupAfterCode,
  isTransportGroup,
} from '../../../components/composition-structure-editor/structure-editing';
import { IconComponent } from '../../../components/icon/icon.component';

/** Linha da composição própria em edição. */
interface Row {
  key: number;
  input_group: ApiStructureGroup;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  input_use: string;
  /** Transporte: item transportado. */
  proprietary_item: string;
}

/** Decimal da API ("0.5000000") para edição ("0,5"). */
function editable(value: string | null): string {
  return value === null || value === '' ? '' : formatNumber(value, 0, 7, { grouping: false });
}

/**
 * Estrutura da composição própria (UC-19, passo 2;
 * /itens-proprios/:id/estrutura). Mesmo editor do 13.2: produção, FIC e
 * itens do SICRO ou próprios (insumos, auxiliares, tempos fixos e
 * transportes). Item próprio traz grupo, descrição e unidade do cadastro;
 * o backend recusa o grupo errado e o ciclo de auxiliares próprias. O
 * transporte leva o item transportado (UC-19, passo 3), e a massa por
 * unidade do material próprio sugere a quantidade em t.
 */
@Component({
  selector: 'app-own-composition-page',
  imports: [IconComponent, FormsModule],
  templateUrl: './own-composition-page.component.html',
  styleUrl: './own-composition-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OwnCompositionPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(BudgetApiService);
  private readonly auth = inject(AuthService);

  readonly itemId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly groupLabels = STRUCTURE_GROUP_LABELS;
  readonly groups = STRUCTURE_GROUPS;
  readonly isTransport = isTransportGroup;

  /** Itens próprios ativos do mesmo domínio (sugestões do código). */
  readonly ownItems = signal<ApiOwnItem[]>([]);
  readonly suggestions = computed(() => this.ownItems().filter((item) => item.code !== this.composition?.code));

  composition: ApiOwnCompositionStructure | null = null;
  production = '';
  fic = '';
  compositionGroup = '';
  rows: Row[] = [];
  private nextKey = 1;

  loading = true;
  saving = false;
  error = '';
  message = '';

  get canEdit(): boolean {
    return !this.auth.user() || this.auth.can('budget-engine/gravar-estrutura-composicao-propria');
  }

  ngOnInit(): void {
    this.api.getOwnCompositionStructure(this.itemId).pipe(refreshView(this.cdr)).subscribe({
      next: (structure) => {
        this.show(structure);
        this.loading = false;
        this.loadOwnItems(structure.team_id);
      },
      error: (error) => {
        this.loading = false;
        this.error = apiErrorMessage(error);
      },
    });
  }

  private loadOwnItems(teamId: number | null): void {
    this.api
      .listOwnItems({ teamId: teamId ?? 'none', active: true })
      .pipe(refreshView(this.cdr))
      .subscribe({ next: (response) => this.ownItems.set(response.results), error: () => undefined });
  }

  private show(structure: ApiOwnCompositionStructure): void {
    this.composition = structure;
    this.production = editable(structure.production);
    this.fic = editable(structure.fic);
    this.compositionGroup = structure.composition_group;
    this.rows = structure.items.map((item) => ({
      key: this.nextKey++,
      input_group: item.input_group as ApiStructureGroup,
      code: item.code,
      description: item.description,
      unit: item.unit,
      quantity: editable(item.quantity),
      input_use: editable(item.input_use),
      proprietary_item: item.proprietary_item ?? '',
    }));
  }

  isOwn(code: string): boolean {
    return this.ownItems().some((item) => item.code === code);
  }

  /**
   * Código do SICRO: o grupo pelo padrão do código. Código de item próprio:
   * grupo, descrição e unidade do cadastro.
   */
  codeChanged(row: Row, code: string): void {
    row.code = code;
    row.input_group = groupAfterCode(row.input_group, code);
    const own = this.ownItems().find((item) => item.code === code.trim().toUpperCase());
    if (own) {
      row.code = own.code;
      row.input_group = own.kind === 'CO' ? 'AX' : own.kind;
      row.description = own.description;
      row.unit = own.unit;
    }
  }

  /**
   * Item transportado: material próprio com massa por unidade e a linha
   * dele na estrutura sugerem a quantidade do transporte (t por unidade da
   * composição = quantidade do material × massa), se ainda estiver vazia.
   */
  transportedChanged(row: Row, code: string): void {
    row.proprietary_item = code;
    const value = code.trim().toUpperCase();
    const material = this.ownItems().find((item) => item.code === value && item.kind === 'MA');
    const line = this.rows.find((item) => item.input_group === 'MA' && item.code === value);
    if (row.quantity === '' && material?.unit_mass && line && line.quantity !== '') {
      const tons = Number(normalizeDecimal(line.quantity)) * Number(material.unit_mass);
      if (Number.isFinite(tons)) {
        row.quantity = formatNumber(tons.toFixed(7), 0, 7, { grouping: false });
      }
    }
  }

  addRow(): void {
    this.rows = [
      ...this.rows,
      {
        key: this.nextKey++,
        input_group: 'MA',
        code: '',
        description: '',
        unit: '',
        quantity: '',
        input_use: '',
        proprietary_item: '',
      },
    ];
  }

  removeRow(row: Row): void {
    this.rows = this.rows.filter((item) => item.key !== row.key);
  }

  get invalidReason(): string {
    if (!(Number(normalizeDecimal(this.production)) > 0)) {
      return 'Informe a produção da equipe (maior que zero).';
    }
    for (const row of this.rows) {
      if (!row.code.trim()) {
        return 'Informe o código de todos os itens.';
      }
      if (row.quantity === '' || Number.isNaN(Number(normalizeDecimal(row.quantity)))) {
        return `Informe a quantidade de ${row.code}.`;
      }
      if (row.input_group === 'EQ') {
        const use = Number(normalizeDecimal(row.input_use));
        if (row.input_use === '' || Number.isNaN(use) || use < 0 || use > 1) {
          return `Equipamento ${row.code}: utilização produtiva de 0 a 1.`;
        }
      }
      if (isTransportGroup(row.input_group) && !row.proprietary_item.trim()) {
        return `Transporte ${row.code}: informe o item transportado.`;
      }
    }
    return '';
  }

  save(): void {
    if (!this.composition || this.invalidReason || this.saving) {
      return;
    }
    this.saving = true;
    this.error = this.message = '';
    this.api
      .saveOwnCompositionStructure(this.composition.id, {
        production: normalizeDecimal(this.production),
        fic: normalizeDecimal(this.fic || '0'),
        composition_group: this.compositionGroup.trim(),
        items: this.rows.map((row) => ({
          input_group: row.input_group,
          code: row.code.trim(),
          description: row.description.trim(),
          unit: row.unit.trim(),
          quantity: normalizeDecimal(row.quantity),
          input_use: row.input_group === 'EQ' ? normalizeDecimal(row.input_use) : null,
          proprietary_item: isTransportGroup(row.input_group) ? row.proprietary_item.trim().toUpperCase() : '',
        })),
      })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (structure) => {
          this.saving = false;
          this.show(structure);
          this.message = `Estrutura de ${structure.code} gravada.`;
        },
        error: (error) => {
          this.saving = false;
          this.error = apiErrorMessage(error);
        },
      });
  }
}
