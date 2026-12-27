import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
  output,
  ChangeDetectorRef,
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';


import { HttpErrorResponse } from '@angular/common/http';

import { RouterLink } from '@angular/router';
import { IconComponent } from '../../../../components/icon/icon.component';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import {
  Observable,
  catchError,
  debounceTime,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';

import {
  Budget,
  CompositionCatalogItem,
  ServiceItem,
} from '../../../../models/budget.model';

import { ProjectService } from '../../../../services/project.service';

import { CompositionCalculationRequest } from '../../../../core/integrations/composition/composition.models';

import { CompositionService } from '../../../../core/integrations/composition/composition.service';

import { apiErrorMessage } from '../../../../core/api/api-error';

import { SicroCompositionCatalogService } from '../../../../services/sicro-composition-catalog.service';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiOwnItem } from '../../../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../../../core/integrations/budget/budget-api.service';
import { refreshView } from '../../../../core/view/refresh-view';
import { formatMonthYear } from '../../../../core/format/format';

/** Sugestão da busca de composições (pricebook-engine). */
export interface CompositionSuggestion {
  code: string;
  description: string;
  /**
   * Data-base (AAAA-MM-DD) mais recente em que a composição
   * existe no catálogo; null quando desconhecida.
   */
  latestReferenceDate?: string | null;
  /** UC-19: composição própria do domínio do projeto. */
  own?: boolean;
  /** Unidade do cadastro próprio; SICRO é consultado na data-base escolhida. */
  unit?: string;
}

/** Maior data ISO (AAAA-MM-DD) da lista, ou null se vazia. */
export function latestIsoDate(
  dates: readonly string[] | null | undefined,
): string | null {
  const valid = (dates ?? []).filter((date) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date),
  );

  // Em ISO, a ordem alfabética é a ordem cronológica.
  return valid.length > 0 ? [...valid].sort()[valid.length - 1] : null;
}

/** Busca só a partir deste número de caracteres. */
const MIN_COMPOSITION_SEARCH_LENGTH = 2;

/**
 * Formulário "Adicionar composição" da tela do orçamento: busca a
 * composição no catálogo SICRO, sugere (ou trava) a data-base de
 * referência, pede o custo ao composition-engine e grava no orçamento.
 * Avisa o pai com `saved` para ele recalcular os custos.
 */
@Component({
  selector: 'app-budget-composition-form',
  imports: [IconComponent, RouterLink, ReactiveFormsModule],
  templateUrl: './budget-composition-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetCompositionFormComponent implements OnInit {
  readonly monthYear = formatMonthYear;

  private readonly cdr = inject(ChangeDetectorRef);

  private readonly projectService = inject(ProjectService);

  private readonly compositionService = inject(CompositionService);

  private readonly sicroCatalog = inject(SicroCompositionCatalogService);

  private readonly budgetApi = inject(BudgetApiService);

  private readonly auth = inject(AuthService);

  /** UC-19: composições próprias ativas do projeto, para a busca. */
  ownCompositions: ApiOwnItem[] = [];

  /** Filtro "Só próprias": a busca não consulta o SICRO. */
  onlyOwn = false;

  private readonly destroyRef = inject(DestroyRef);

  readonly budget = input.required<Budget>();

  /** Serviço que recebe a composição. */
  readonly service = input.required<ServiceItem>();

  /** Composições já conhecidas: alternativa quando o catálogo falha. */
  readonly compositions = input<CompositionCatalogItem[]>([]);

  readonly saved = output<void>();

  readonly cancelled = output<void>();

  isCalculatingComposition = false;

  compositionCalculationError: string | null = null;

  /**
   * Data-base de referência que a composição escolhida já usa neste
   * orçamento. Enquanto definida, o campo fica travado nela: a mesma
   * composição tem uma só estrutura (e um só custo) no orçamento.
   */
  lockedReferenceDate: string | null = null;

  readonly compositionForm = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),

    referenceDate: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),

    factor: new FormControl(1, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.000001)],
    }),

    /* Vínculo de BDI do orçamento; vazio = BDI ainda não definido. */
    budgetBdiId: new FormControl('', {
      nonNullable: true,
    }),
  });

  /*
   * Busca de composição em tempo real (código ou descrição),
   * pelo catálogo SICRO do pricebook-engine.
   */
  readonly compositionSearch = new FormControl('', { nonNullable: true });

  compositionSuggestions: CompositionSuggestion[] = [];

  selectedComposition: CompositionSuggestion | null = null;

  isSearchingCompositions = false;

  compositionSearchError: string | null = null;

  showCompositionSuggestions = false;

  activeSuggestionIndex = -1;

  constructor() {
    this.watchCompositionSearch();
  }

  ngOnInit(): void {
    const bdis = this.budget().bdis;

    // Com um único BDI no orçamento, ele já vem escolhido.
    this.compositionForm.controls.budgetBdiId.setValue(
      bdis.length === 1 ? bdis[0].id : '',
    );

    this.loadOwnCompositions();
  }

  private loadOwnCompositions(): void {
    const projectId = this.budget().projectId;

    if (!projectId || (this.auth.user() && !this.auth.can('budget-engine/listar-itens-proprios'))) {
      return;
    }

    this.budgetApi
      .listOwnItems({ projectId, kind: 'CO', active: true })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (response) => (this.ownCompositions = response.results),
        error: () => undefined,
      });
  }

  /** Liga ou desliga o filtro "Só próprias" e refaz a busca. */
  toggleOnlyOwn(value: boolean): void {
    this.onlyOwn = value;
    this.compositionSearch.setValue(this.compositionSearch.value);
  }

  /** Composições próprias que casam com o termo (código ou descrição). */
  private findOwnCompositions(term: string): CompositionSuggestion[] {
    const needle = term.toLowerCase();

    return this.ownCompositions
      .filter(
        (item) =>
          item.code.toLowerCase().startsWith(needle) ||
          item.description.toLowerCase().includes(needle),
      )
      .map((item) => ({ code: item.code, description: item.description, own: true, unit: item.unit }));
  }

  cancel(): void {
    if (!this.isCalculatingComposition) {
      this.cancelled.emit();
    }
  }

  /**
   * A cada digitação (com pausa de 300 ms), consulta o
   * pricebook-engine. Uma nova digitação cancela a anterior.
   */
  private watchCompositionSearch(): void {
    this.compositionSearch.valueChanges
      .pipe(
        map((value) => value.trim()),

        tap((term) => {
          // Texto mudou: a composição escolhida deixa de valer.
          if (
            this.selectedComposition &&
            term !== this.compositionLabel(this.selectedComposition)
          ) {
            this.clearSelectedComposition();
          }
        }),

        debounceTime(300),

        switchMap((term) => this.findCompositions(term)),

        takeUntilDestroyed(this.destroyRef),
      )
      .pipe(refreshView(this.cdr))
      .subscribe((suggestions) => {
        this.compositionSuggestions = suggestions;

        this.activeSuggestionIndex = suggestions.length > 0 ? 0 : -1;

        this.isSearchingCompositions = false;
      });
  }

  private findCompositions(term: string): Observable<CompositionSuggestion[]> {
    this.compositionSearchError = null;

    if (
      term.length < MIN_COMPOSITION_SEARCH_LENGTH ||
      (this.selectedComposition &&
        term === this.compositionLabel(this.selectedComposition))
    ) {
      this.isSearchingCompositions = false;
      return of([]);
    }

    this.isSearchingCompositions = true;

    this.showCompositionSuggestions = true;

    const own = this.findOwnCompositions(term);

    if (this.onlyOwn) {
      return of(own);
    }

    return this.sicroCatalog.searchCompositions(term).pipe(
      map((response) => [
        ...own,
        ...response.results.map((item) => ({
          code: item.code,
          description:
            item.descriptions.find((d) => d.group === 'CO')?.description ??
            item.descriptions[0]?.description ??
            '',
          latestReferenceDate: latestIsoDate(item.source_files),
        })),
      ]),

      catchError((error: unknown) => {
        console.error('Erro ao buscar composições:', error);

        this.compositionSearchError =
          'Não foi possível consultar o catálogo de composições. ' +
          'Mostrando só as composições já conhecidas.';

        return of([...own, ...this.findLocalCompositions(term)]);
      }),
    );
  }

  /** Alternativa sem rede: composições já conhecidas pela tela. */
  private findLocalCompositions(term: string): CompositionSuggestion[] {
    const needle = term.toLowerCase();

    return this.compositions()
      .filter(
        (item) =>
          item.code.toLowerCase().startsWith(needle) ||
          item.description.toLowerCase().includes(needle),
      )
      .slice(0, 15)
      .map((item) => ({
        code: item.code,
        description: item.description,
      }));
  }

  compositionLabel(composition: CompositionSuggestion): string {
    return `${composition.code} — ${composition.description}`;
  }

  /**
   * Escolhe a composição: preenche o código do formulário e,
   * se ainda vazia, a data-base de referência.
   */
  selectComposition(composition: CompositionSuggestion): void {
    this.selectedComposition = composition;

    this.compositionForm.controls.code.setValue(composition.code);

    this.compositionSearch.setValue(this.compositionLabel(composition), {
      emitEvent: false,
    });

    this.compositionSuggestions = [];

    this.showCompositionSuggestions = false;

    this.activeSuggestionIndex = -1;

    this.compositionCalculationError = null;

    this.fillReferenceDate(composition);
  }

  private clearSelectedComposition(): void {
    this.selectedComposition = null;

    this.compositionForm.controls.code.setValue('');

    this.unlockReferenceDate();
  }

  /**
   * Teclado na busca: setas navegam, Enter escolhe e Esc fecha.
   */
  onCompositionSearchKeydown(event: KeyboardEvent): void {
    const count = this.compositionSuggestions.length;

    switch (event.key) {
      case 'ArrowDown':
        if (count > 0) {
          event.preventDefault();
          this.showCompositionSuggestions = true;
          this.activeSuggestionIndex = (this.activeSuggestionIndex + 1) % count;
        }
        break;

      case 'ArrowUp':
        if (count > 0) {
          event.preventDefault();
          this.activeSuggestionIndex =
            (this.activeSuggestionIndex - 1 + count) % count;
        }
        break;

      case 'Enter':
        // Enter na busca escolhe a sugestão, não envia o formulário.
        if (this.showCompositionSuggestions && count > 0) {
          event.preventDefault();
          this.selectComposition(
            this.compositionSuggestions[
              Math.max(this.activeSuggestionIndex, 0)
            ],
          );
        }
        break;

      case 'Escape':
        this.showCompositionSuggestions = false;
        break;
    }
  }

  onCompositionSearchBlur(): void {
    // Espera o clique numa sugestão antes de fechar a lista.
    setTimeout(() => {
      this.showCompositionSuggestions = false;
      this.cdr.markForCheck();
    }, 150);
  }

  onCompositionSearchFocus(): void {
    if (this.compositionSuggestions.length > 0) {
      this.showCompositionSuggestions = true;
    }
  }

  /** Data-base de referência da composição já gravada no orçamento. */
  private existingReferenceDate(code: string): string | null {
    for (const service of this.budget().services ?? []) {
      const composition = service.compositions.find(
        (item) => item.code === code,
      );

      if (composition?.referenceDate) {
        return composition.referenceDate;
      }
    }

    return null;
  }

  private unlockReferenceDate(): void {
    this.lockedReferenceDate = null;

    this.compositionForm.controls.referenceDate.enable();
  }

  /**
   * Preenche a data-base de referência da composição escolhida.
   *
   * Se o catálogo conhece as datas-base em que a composição
   * existe, usa a mais recente (substituindo o valor anterior,
   * que pode ser de outra composição). Senão, só preenche o
   * campo vazio: com a data conhecida pela tela ou com a
   * data-base do orçamento. O usuário pode alterar depois.
   *
   * Exceção: se a composição já está no orçamento, usa a data-base
   * dela e trava o campo, porque o budget-engine recusa a mesma
   * composição com outra data-base de referência.
   *
   * O input HTML do tipo date utiliza o formato ISO.
   */
  private fillReferenceDate(composition: CompositionSuggestion): void {
    const control = this.compositionForm.controls.referenceDate;

    const existing = this.existingReferenceDate(composition.code);

    if (existing) {
      control.setValue(existing);
      control.disable();
      this.lockedReferenceDate = existing;
      return;
    }

    this.unlockReferenceDate();

    if (composition.latestReferenceDate) {
      control.setValue(composition.latestReferenceDate);
      return;
    }

    if (control.value) {
      return;
    }

    const known = this.compositions().find(
      (item) => item.code === composition.code,
    )?.referenceDate;

    const date = known || this.budget().monetaryBaseDate || '';

    if (!date) {
      return;
    }

    try {
      control.setValue(this.normalizeDateForApi(date));
    } catch {
      control.setValue('');
    }
  }

  /**
   * Solicita o cálculo da composição ao Composition Engine
   * exclusivamente por meio do Manifold API.
   *
   * O custo unitário é retornado pelo backend.
   * O Angular não executa o cálculo do custo da composição.
   */
  addComposition(): void {
    const budget = this.budget();

    const selectedService = this.service();

    if (
      !budget ||
      !selectedService ||
      this.compositionForm.invalid ||
      this.isCalculatingComposition
    ) {
      this.compositionForm.markAllAsTouched();

      return;
    }

    const compositionCode = this.compositionForm.controls.code.value;

    const catalogComposition =
      this.selectedComposition?.code === compositionCode
        ? this.selectedComposition
        : this.compositions().find((item) => item.code === compositionCode);

    if (!catalogComposition) {
      this.compositionCalculationError =
        'A composição selecionada não foi encontrada.';

      return;
    }

    const factor = this.compositionForm.controls.factor.value;

    if (this.selectedComposition?.own && this.selectedComposition.code === compositionCode) {
      this.addOwnComposition(catalogComposition, factor);
      return;
    }

    let request: CompositionCalculationRequest;

    /*
     * O Composition Engine recebe AAAA-MM-DD; o campo da tela aceita
     * também DD/MM/AAAA.
     */
    try {
      request = {
        composition_code: catalogComposition.code,

        source_file_uf: budget.sourceFileUf,

        type_system: budget.typeSystem,

        methodology: budget.methodology,

        monetary_base_date: this.normalizeDateForApi(budget.monetaryBaseDate),

        reference_base_date: this.normalizeDateForApi(
          this.compositionForm.controls.referenceDate.value,
        ),
      };
    } catch (error: unknown) {
      this.compositionCalculationError = this.getCalculationErrorMessage(error);

      return;
    }

    this.compositionCalculationError = null;

    this.isCalculatingComposition = true;

    this.compositionService.calculate(request).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        /*
         * O custo unitário vem do backend; o orçamento guarda código,
         * unidade, data de referência e fator. A quantidade (serviço × fator)
         * é montada no mapeamento.
         */
        this.sicroCatalog
          .compositionUnit(response.composition_id, response.reference_base_date)
          .pipe(refreshView(this.cdr))
          .subscribe({
            next: (unit) => {
              if (!unit.trim()) {
                this.compositionCalculationError =
                  'A unidade da composição não foi encontrada no cadastro SICRO para a data-base selecionada.';
                this.isCalculatingComposition = false;
                return;
              }

              this.projectService
                .addCompositionToService(
                  budget.id,
                  selectedService,
                  {
                    code: response.composition_id,
                    unit,
                    referenceDate: response.reference_base_date,
                    factor,
                    budgetBdiId:
                      this.compositionForm.controls.budgetBdiId.value || null,
                  },
                  {
                    description: catalogComposition.description,
                    unitCost: String(response.unit_cost),
                  },
                )
                .pipe(refreshView(this.cdr))
                .subscribe({
                  next: () => {
                    this.isCalculatingComposition = false;
                    this.saved.emit();
                  },
                  error: (error: unknown) => {
                    this.compositionCalculationError = apiErrorMessage(error);
                    this.isCalculatingComposition = false;
                  },
                });
            },
            error: (error: unknown) => {
              this.compositionCalculationError = apiErrorMessage(error);
              this.isCalculatingComposition = false;
            },
          });
      },

      error: (error: unknown) => {
        this.compositionCalculationError =
          this.getCalculationErrorMessage(error);

        this.isCalculatingComposition = false;
      },
    });
  }

  /**
   * Composição própria (UC-19): não existe no SICRO, então não há prévia
   * no composition-engine; grava e o pai recalcula o orçamento, que manda
   * a estrutura própria no cálculo.
   */
  private addOwnComposition(composition: CompositionSuggestion, factor: number): void {
    let referenceDate: string;

    try {
      referenceDate = this.normalizeDateForApi(this.compositionForm.controls.referenceDate.value);
    } catch (error: unknown) {
      this.compositionCalculationError = this.getCalculationErrorMessage(error);
      return;
    }

    this.compositionCalculationError = null;
    this.isCalculatingComposition = true;

    const unit = composition.unit?.trim();
    if (!unit) {
      this.compositionCalculationError =
        'A unidade da composição própria não foi encontrada no cadastro.';
      return;
    }

    this.projectService
      .addCompositionToService(
        this.budget().id,
        this.service(),
        {
          code: composition.code,
          unit,
          referenceDate,
          factor,
          budgetBdiId: this.compositionForm.controls.budgetBdiId.value || null,
        },
        { description: composition.description },
      )
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: () => {
          this.isCalculatingComposition = false;
          this.saved.emit();
        },
        error: (error: unknown) => {
          this.compositionCalculationError = apiErrorMessage(error);
          this.isCalculatingComposition = false;
        },
      });
  }

  /**
   * Normaliza datas DD/MM/AAAA ou AAAA-MM-DD
   * para o formato ISO exigido pela API.
   */
  private normalizeDateForApi(value: string): string {
    const normalizedValue = value.trim();

    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalizedValue);

    if (isoMatch) {
      return this.validateIsoDate(normalizedValue);
    }

    const brazilianMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(normalizedValue);

    if (brazilianMatch) {
      const isoDate = `${brazilianMatch[3]}-${brazilianMatch[2]}-${brazilianMatch[1]}`;

      return this.validateIsoDate(isoDate);
    }

    throw new Error(
      `Data inválida: "${value}". Utilize DD/MM/AAAA ou AAAA-MM-DD.`,
    );
  }

  /**
   * Verifica se a data ISO representa uma data válida.
   */
  private validateIsoDate(value: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    if (!match) {
      throw new Error(`Data inválida: "${value}".`);
    }

    const year = Number(match[1]);

    const month = Number(match[2]);

    const day = Number(match[3]);

    const date = new Date(Date.UTC(year, month - 1, day));

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      throw new Error(`A data "${value}" não é válida.`);
    }

    return value;
  }

  /**
   * Converte erros HTTP ou de validação em mensagens
   * que possam ser apresentadas no formulário.
   */
  private getCalculationErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const detail = error.error?.detail;

      if (typeof detail === 'string') {
        return detail;
      }

      if (typeof error.error === 'string' && error.error.trim()) {
        return error.error;
      }

      if (error.status === 0) {
        return (
          'Não foi possível conectar ao Manifold API. ' +
          'Verifique se o backend está disponível.'
        );
      }

      return (
        `Não foi possível calcular a composição. ` +
        `Resposta HTTP ${error.status}.`
      );
    }

    if (error instanceof Error) {
      return error.message;
    }

    return 'Ocorreu um erro durante o cálculo da composição.';
  }
}
