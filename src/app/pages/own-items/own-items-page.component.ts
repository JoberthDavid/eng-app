import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, filter, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { formatNumber, normalizeDecimal } from '../../core/format/format';
import { ApiOwnItem, ApiOwnItemKind } from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { refreshView } from '../../core/view/refresh-view';
import { IconComponent } from '../../components/icon/icon.component';

export const OWN_KIND_LABELS: Record<ApiOwnItemKind, string> = {
  MA: 'Material',
  EQ: 'Equipamento',
  MO: 'Mão de obra',
  CO: 'Composição',
};

export const OWN_KINDS: ApiOwnItemKind[] = ['MA', 'EQ', 'MO', 'CO'];

/** Unidade sugerida para o tipo novo. */
const DEFAULT_UNITS: Record<ApiOwnItemKind, string> = { MA: '', EQ: 'h', MO: 'h', CO: '' };

interface Draft {
  description: string;
  unit: string;
  unit_mass: string;
  code: string;
}

/**
 * Itens próprios (UC-19; /itens-proprios): material, equipamento, mão de
 * obra e composição que não existem no SICRO. A estrutura da composição
 * fica em /itens-proprios/:id/estrutura. O item é do usuário ou de uma equipe dele
 * e serve aos projetos desse domínio; o preço é informado em cada projeto
 * (Projeto › Preços dos itens próprios).
 */
@Component({
  selector: 'app-own-items-page',
  imports: [IconComponent, FormsModule, RouterLink],
  templateUrl: './own-items-page.component.html',
  styleUrl: './own-items-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OwnItemsPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly api = inject(BudgetApiService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(ConfirmDialogService);

  readonly kindLabels = OWN_KIND_LABELS;
  readonly kinds = OWN_KINDS;
  readonly formatNumber = formatNumber;

  readonly items = signal<ApiOwnItem[]>([]);
  readonly kindFilter = signal<ApiOwnItemKind | ''>('');
  readonly search = signal('');
  readonly showInactive = signal(false);

  readonly visible = computed(() => {
    const term = this.search().trim().toLowerCase();
    return this.items().filter(
      (item) =>
        (!this.kindFilter() || item.kind === this.kindFilter()) &&
        (this.showInactive() || item.active) &&
        (!term || `${item.code} ${item.description}`.toLowerCase().includes(term)),
    );
  });

  readonly counts = computed(() => {
    const counts: Record<string, number> = { '': 0, MA: 0, EQ: 0, MO: 0, CO: 0 };
    for (const item of this.items()) {
      if (this.showInactive() || item.active) {
        counts[item.kind]++;
        counts['']++;
      }
    }
    return counts;
  });

  loading = true;
  saving = false;
  error = '';
  message = '';

  /** Formulário de item novo. */
  kind: ApiOwnItemKind = 'MA';
  /** '' = pessoal; senão o id da equipe. */
  domain = '';
  code = '';
  suggestedCode = '';
  description = '';
  unit = '';
  unitMass = '';

  /** Linha em edição. */
  editingId: number | null = null;
  draft: Draft = { description: '', unit: '', unit_mass: '', code: '' };

  get teams(): { id: number; name: string }[] {
    return this.auth.user()?.teams ?? [];
  }

  get canEdit(): boolean {
    return !this.auth.user() || this.auth.can('budget-engine/criar-item-proprio');
  }

  get canSubmit(): boolean {
    return !this.saving && this.description.trim() !== '' && this.unit.trim() !== '' && this.massValid(this.unitMass);
  }

  ngOnInit(): void {
    this.load();
    if (this.canEdit) {
      this.suggestCode();
    }
  }

  load(): void {
    this.api.listOwnItems().pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        this.items.set(response.results);
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.error = apiErrorMessage(error);
      },
    });
  }

  domainLabel(item: ApiOwnItem): string {
    if (item.team_id === null) {
      return 'Pessoal';
    }
    const team = this.teams.find((entry) => entry.id === item.team_id);
    return team ? `Equipe ${team.name}` : `Equipe ${item.team_id}`;
  }

  massValid(value: string): boolean {
    return !value.trim() || !Number.isNaN(Number(normalizeDecimal(value)));
  }

  changeKind(kind: ApiOwnItemKind): void {
    this.kind = kind;
    this.unit = DEFAULT_UNITS[kind];
    this.unitMass = '';
    this.suggestCode();
  }

  changeDomain(domain: string): void {
    this.domain = domain;
    this.suggestCode();
  }

  /** Sugere o próximo código do tipo no domínio; o usuário pode trocar. */
  suggestCode(): void {
    const teamId = this.domain ? Number(this.domain) : null;
    this.api.nextOwnItemCode(this.kind, teamId).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        if (!this.code || this.code === this.suggestedCode) {
          this.code = response.code;
        }
        this.suggestedCode = response.code;
      },
      error: () => undefined,
    });
  }

  add(): void {
    if (!this.canSubmit) {
      return;
    }
    this.run(
      this.api.createOwnItem({
        kind: this.kind,
        code: this.code.trim(),
        description: this.description.trim(),
        unit: this.unit.trim(),
        unit_mass: this.kind === 'MA' && this.unitMass.trim() ? normalizeDecimal(this.unitMass) : null,
        team_id: this.domain ? Number(this.domain) : null,
      }),
      (created) => {
        this.items.update((list) => sortItems([...list, created]));
        this.message =
          created.kind === 'CO'
            ? `${created.code} cadastrada. Monte a estrutura dela em "Estrutura".`
            : `${created.code} cadastrado. Informe o preço dele em cada projeto que o usar.`;
        this.description = this.unitMass = '';
        this.code = '';
        this.unit = DEFAULT_UNITS[this.kind];
        this.suggestCode();
      },
    );
  }

  edit(item: ApiOwnItem): void {
    this.editingId = item.id;
    this.draft = {
      code: item.code,
      description: item.description,
      unit: item.unit,
      unit_mass: item.unit_mass === null ? '' : formatNumber(item.unit_mass, 0, 6, { grouping: false }),
    };
    this.message = '';
  }

  cancelEdit(): void {
    this.editingId = null;
  }

  save(item: ApiOwnItem): void {
    if (!this.draft.description.trim() || !this.draft.unit.trim() || !this.massValid(this.draft.unit_mass)) {
      return;
    }
    this.run(
      this.api.updateOwnItem(item.id, {
        ...(item.in_use ? {} : { code: this.draft.code.trim() }),
        description: this.draft.description.trim(),
        unit: this.draft.unit.trim(),
        ...(item.kind === 'MA'
          ? { unit_mass: this.draft.unit_mass.trim() ? normalizeDecimal(this.draft.unit_mass) : null }
          : {}),
      }),
      (saved) => {
        this.replace(saved);
        this.editingId = null;
        this.message = `${saved.code} gravado.`;
      },
    );
  }

  toggleActive(item: ApiOwnItem): void {
    this.run(this.api.updateOwnItem(item.id, { active: !item.active }), (saved) => {
      this.replace(saved);
      this.message = saved.active ? `${saved.code} reativado.` : `${saved.code} inativado: não aparece para novos usos.`;
    });
  }

  remove(item: ApiOwnItem): void {
    this.dialog
      .confirm(`Excluir o item próprio ${item.code}?`, { confirmLabel: 'Excluir', danger: true })
      .pipe(
        filter(Boolean),
        switchMap(() => {
          this.saving = true;
          this.error = '';
          return this.api.deleteOwnItem(item.id);
        }),
        refreshView(this.cdr),
      )
      .subscribe({
        next: () => {
          this.saving = false;
          this.items.update((list) => list.filter((row) => row.id !== item.id));
          this.message = `${item.code} excluído.`;
          this.suggestCode();
        },
        error: (error) => {
          this.saving = false;
          this.error = apiErrorMessage(error);
        },
      });
  }

  private replace(saved: ApiOwnItem): void {
    this.items.update((list) => sortItems(list.map((row) => (row.id === saved.id ? saved : row))));
  }

  private run<T>(request: Observable<T>, done: (result: T) => void): void {
    this.saving = true;
    this.error = '';
    this.message = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (result) => {
        this.saving = false;
        done(result);
      },
      error: (error) => {
        this.saving = false;
        this.error = apiErrorMessage(error);
      },
    });
  }
}

function sortItems(items: ApiOwnItem[]): ApiOwnItem[] {
  return [...items].sort((a, b) => a.kind.localeCompare(b.kind) || a.code.localeCompare(b.code));
}
