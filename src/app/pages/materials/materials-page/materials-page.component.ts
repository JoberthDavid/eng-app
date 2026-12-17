import {
  Component,
  DestroyRef,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { FormControl, ReactiveFormsModule } from '@angular/forms';

import {
  Subject,
  debounceTime,
  distinctUntilChanged,
  switchMap,
  catchError,
  of,
  tap,
} from 'rxjs';

import { Material } from '../../../models/material.model';

import {
  MATERIALS_PAGE_SIZE,
  MaterialFilters,
  MaterialPage,
  MaterialService,
} from '../../../services/material.service';

import { apiErrorMessage } from '../../../core/api/api-error';
import { formatUnitPrice } from '../../../core/format/format';
import { refreshView } from '../../../core/view/refresh-view';

/*
 * Catálogo de materiais SICRO (UC2): preços do pricebook-engine,
 * com busca por código ou descrição e filtros de UF e data-base.
 */
@Component({
  selector: 'app-materials-page',
  imports: [ReactiveFormsModule],
  templateUrl: './materials-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './materials-page.component.scss',
})
export class MaterialsPageComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly materialService = inject(MaterialService);

  private readonly destroyRef = inject(DestroyRef);

  /* Busca com pausa de 300 ms, como a de composições. */
  readonly searchTerm = new FormControl('', { nonNullable: true });

  readonly uf = new FormControl('', { nonNullable: true });

  readonly referenceDate = new FormControl('', { nonNullable: true });

  ufOptions: string[] = [];

  referenceDateOptions: string[] = [];

  materials: Material[] = [];

  total = 0;

  offset = 0;

  readonly pageSize = MATERIALS_PAGE_SIZE;

  isLoading = false;

  error: string | null = null;

  private readonly requests = new Subject<number>();

  constructor() {
    this.requests
      .pipe(
        tap(() => {
          this.isLoading = true;
          this.error = null;
        }),
        switchMap((offset) =>
          this.materialService.search(this.filters, offset).pipe(
            tap(() => {
              this.offset = offset;
            }),
            catchError((error: unknown) => {
              this.error = apiErrorMessage(error);
              return of<MaterialPage>({ items: [], total: 0 });
            }),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .pipe(refreshView(this.cdr))
      .subscribe((page) => {
        this.materials = page.items;
        this.total = page.total;
        this.isLoading = false;
      });

    this.searchTerm.valueChanges
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .pipe(refreshView(this.cdr))
      .subscribe(() => this.reload());

    this.uf.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(refreshView(this.cdr))
      .subscribe(() => this.reload());

    this.referenceDate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(refreshView(this.cdr))
      .subscribe(() => this.reload());

    this.loadFilterOptions();
  }

  get filters(): MaterialFilters {
    return {
      searchTerm: this.searchTerm.value,
      uf: this.uf.value,
      referenceDate: this.referenceDate.value,
    };
  }

  get pageStart(): number {
    return this.total === 0 ? 0 : this.offset + 1;
  }

  get pageEnd(): number {
    return Math.min(this.offset + this.pageSize, this.total);
  }

  get hasPrevious(): boolean {
    return this.offset > 0;
  }

  get hasNext(): boolean {
    return this.offset + this.pageSize < this.total;
  }

  /**
   * Opções de UF e data-base dos arquivos carregados. Começa pela
   * data-base mais recente, para não misturar meses na lista.
   */
  private loadFilterOptions(): void {
    this.materialService.loadFilterOptions().pipe(refreshView(this.cdr)).subscribe({
      next: (options) => {
        this.ufOptions = options.ufs;
        this.referenceDateOptions = options.referenceDates;

        const latest = options.referenceDates[0] ?? '';

        if (latest) {
          // valueChanges dispara a primeira busca.
          this.referenceDate.setValue(latest);
        } else {
          this.reload();
        }
      },
      error: () => {
        // Sem as opções, a busca ainda funciona sem filtros.
        this.reload();
      },
    });
  }

  reload(): void {
    this.requests.next(0);
  }

  previousPage(): void {
    if (this.hasPrevious) {
      this.requests.next(Math.max(0, this.offset - this.pageSize));
    }
  }

  nextPage(): void {
    if (this.hasNext) {
      this.requests.next(this.offset + this.pageSize);
    }
  }

  clearFilters(): void {
    this.searchTerm.setValue('', { emitEvent: false });
    this.uf.setValue('', { emitEvent: false });
    this.referenceDate.setValue('', { emitEvent: false });
    this.reload();
  }

  formatDate(value: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return match ? `${match[2]}/${match[1]}` : value;
  }

  /** Preço do insumo, sempre com 4 casas, como o SICRO publica. */
  formatMoney(value: string): string {
    return formatUnitPrice(value);
  }
}
