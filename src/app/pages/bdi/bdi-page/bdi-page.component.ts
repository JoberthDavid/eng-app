import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import { EMPTY, Subject, catchError, debounceTime, finalize, switchMap } from 'rxjs';

import {
  Bdi,
  BdiQuota,
  BdiMethod,
  BdiRow,
  BdiGroupTotal,
  BdiCreateRequest,
  BdiQuotaInput,
  BdiResult
} from '../../../models/bdi.model';

import { BdiService } from '../../../services/bdi.service';
import { AuthService } from '../../../core/auth/auth.service';


@Component({
  selector: 'app-bdi-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './bdi-page.component.html',
  styleUrl: './bdi-page.component.scss'
})
export class BdiPageComponent implements OnInit {

  private readonly auth = inject(AuthService);

  /** Botões de gravação conforme o grupo (o Revisor só consulta; o gateway confere de novo). */
  get canCreate(): boolean {
    return this.auth.allows('budget-engine/criar-bdi');
  }

  get canUpdate(): boolean {
    return this.auth.allows('budget-engine/atualizar-bdi');
  }

  get canCreateMethod(): boolean {
    return this.auth.allows('budget-engine/criar-metodo-bdi');
  }
  private readonly bdiService = inject(BdiService);
  private readonly route = inject(ActivatedRoute);
  readonly router = inject(Router);

  bdis: Bdi[] = [];
  selectedBdi: Bdi | null = null;

  bdiLoading = false;
  bdiError: string | null = null;

  rows: BdiRow[] = [];

  bdiOverPv = 0;
  bdiOverCd = 0;
  pvOverCd = 1;

  /** Cálculo das parcelas pelo budget-engine (calcular-bdi). */
  isCalculating = false;
  calculationError: string | null = null;

  private readonly calculationRequests = new Subject<BdiRow[]>();
  private readonly destroyRef = inject(DestroyRef);

  isCreating = false;
  bdiMethods: BdiMethod[] = [];

  isEditing = false;
  isSaving = false;
  isDeleting = false;
  originalBdi: Bdi | null = null;

  /**
   * Orçamento de origem (query param `orcamento`).
   *
   * Quando a tela de BDI é aberta a partir de um orçamento,
   * criar, salvar, excluir ou cancelar devolve o usuário
   * automaticamente para esse orçamento.
   */
  returnBudgetId: string | null = null;


  get isFormEditable(): boolean {
    return this.isCreating || this.isEditing;
  }

  /** Formulário inline de cadastro de método. */
  isAddingMethod = false;
  newMethodName = '';
  isSavingMethod = false;
  methodError: string | null = null;


  /**
   * Gera o identificador do BDI a partir do valor total
   * (BDI sobre CD) e do método, por exemplo
   * "bdi-34-70-sicro". Ele também é enviado como nome.
   *
   * Só é recalculado durante criação/edição: na consulta o
   * identificador salvo é mantido.
   */
  private refreshIdentifier(): void {

    if (!this.selectedBdi || !this.isFormEditable) {
      return;
    }

    const method = this.selectedBdi.method?.method?.trim();

    this.selectedBdi.slug = method
      ? this.generateSlug(
          `bdi ${this.bdiOverCd.toFixed(2)} ${method}`
        )
      : '';

    this.selectedBdi.name = this.selectedBdi.slug;

  }


  /**
   * Gera um identificador compatível com o SlugField do Django.
   */
  private generateSlug(value: string): string {

    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

  }

  ngOnInit(): void {

    this.watchCalculations();

    this.loadBdiMethods();

    const query = this.route.snapshot.queryParamMap;

    this.returnBudgetId = query.get('orcamento');

    const startCreating = query.has('novo');

    this.route.paramMap.subscribe(params => {

      const id = params.get('id');

      if (id) {

        this.loadBdi(Number(id));

        return;
      }

      this.loadBdis();

      // Vindo do orçamento com "Novo BDI": já abre o formulário de criação.
      if (startCreating && this.canCreate) {
        this.novoBdi();
      }

    });

  }

  loadBdi(id: number): void {

    this.bdiLoading = true;

    this.bdiError = null;

    this.isCreating = false;

    this.isEditing = true;

    this.bdiService.getBdi(id)
      .pipe(
        finalize(() => {
          this.bdiLoading = false;
        })
      )
      .subscribe({

        next: bdi => {

          this.selectedBdi = structuredClone(bdi);

          this.originalBdi = structuredClone(bdi);

          this.bdis = [
            ...this.bdis.filter(item => item.id !== bdi.id),
            bdi
          ];

          this.loadRowsFromQuotas();

          this.calculate();

        },

        error: error => {

          console.error(error);

          this.bdiError =
            'Não foi possível carregar o BDI solicitado.';

          this.selectedBdi = null;

        }

      });

  }

  loadBdis(): void {
    console.log('[BDI] loadBdis() iniciado');

    this.bdiLoading = true;
    this.bdiError = null;
    this.selectedBdi = null;

    this.resetCalculation();

    this.bdiService.getBdis().subscribe({
      next: bdis => {
        console.log('[BDI] Callback next executado');
        console.log('[BDI] Tipo da resposta:', Array.isArray(bdis));
        console.log('[BDI] Registros recebidos:', bdis);

        this.bdis = [...bdis];

        console.log('[BDI] this.bdis:', this.bdis);
        console.log('[BDI] Quantidade:', this.bdis.length);

        this.bdiLoading = false;
      },

      error: error => {
        console.error('[BDI] Callback error executado:', error);

        this.bdis = [];
        this.selectedBdi = null;
        this.bdiLoading = false;

        this.bdiError =
          'Não foi possível carregar os dados de BDI.';

        this.resetCalculation();
      }
    });
  }
    
  private loadBdiMethods(): void {
    this.bdiService.getBdiMethods().subscribe({
      next: methods => {
        this.bdiMethods = methods;
      },
      error: error => {
        console.error(
          'Erro ao carregar métodos de BDI:',
          error
        );
        this.bdiMethods = [];
        this.bdiError =
          'Não foi possível carregar os métodos de BDI.';
      }
    });
  }

  novoBdi(): void {
    this.isCreating = true;
    this.bdiLoading = false;
    this.bdiError = null;

    this.resetCalculation();

    this.selectedBdi = {
      id: 0,
      name: '',
      slug: '',
      method: {
        id: 0,
        method: ''
      },
      observation: '',
      quotas: []
    };

    this.rows = [];
    this.loadBdiMethods();
  }

  onBdiChange(bdi: Bdi | null): void {

    if (!bdi) {

      this.selectedBdi = null;
      this.originalBdi = null;

      this.isCreating = false;
      this.isEditing = false;

      this.bdiError = null;

      this.resetCalculation();

      return;
    }

    this.isCreating = false;
    this.isEditing = false;

    this.bdiLoading = true;
    this.bdiError = null;

    this.bdiService.getBdi(bdi.id).subscribe({

      next: selectedBdi => {

        this.selectedBdi = structuredClone(selectedBdi);
        this.originalBdi = structuredClone(selectedBdi);

        this.loadRowsFromQuotas();

        this.calculate();

        this.bdiLoading = false;

      },

      error: error => {

        console.error('Erro ao carregar BDI:', error);

        this.selectedBdi = null;
        this.originalBdi = null;

        this.bdiError = this.getApiErrorMessage(
          error,
          'Não foi possível carregar o BDI selecionado.'
        );

        this.resetCalculation();

        this.bdiLoading = false;

      }

    });

  }

  onMethodChange(method: BdiMethod | null): void {
    if (!this.selectedBdi) {
      return;
    }

    this.selectedBdi.method =
      method ?? {
        id: 0,
        method: ''
      };

    this.refreshIdentifier();
  }


  startNewMethod(): void {
    this.isAddingMethod = true;
    this.newMethodName = '';
    this.methodError = null;
  }


  cancelNewMethod(): void {
    this.isAddingMethod = false;
    this.newMethodName = '';
    this.methodError = null;
  }


  /**
   * Cadastra o método e já o seleciona no combobox.
   */
  saveNewMethod(): void {

    const name = this.newMethodName.trim();

    if (!name || this.isSavingMethod) {
      this.methodError = name ? null : 'Informe o nome do método.';
      return;
    }

    const existing = this.bdiMethods.find(
      item => item.method.toLowerCase() === name.toLowerCase()
    );

    if (existing) {
      this.onMethodChange(existing);
      this.cancelNewMethod();
      return;
    }

    this.isSavingMethod = true;
    this.methodError = null;

    this.bdiService.createBdiMethod(name)
      .pipe(
        finalize(() => {
          this.isSavingMethod = false;
        })
      )
      .subscribe({

        next: method => {

          this.bdiMethods = [...this.bdiMethods, method];

          this.onMethodChange(method);

          this.cancelNewMethod();

        },

        error: error => {

          console.error(error);

          this.methodError = this.getApiErrorMessage(
            error,
            'Não foi possível cadastrar o método.'
          );

        }

      });

  }

  compareMethods(
    option: BdiMethod | null,
    selected: BdiMethod | null
  ): boolean {
    return option?.id === selected?.id;
  }


  compareBdis(
    option: Bdi | null,
    selected: Bdi | null
  ): boolean {
    return option?.id === selected?.id;
  }


  saveNewBdi(): void {

    const request = this.buildBdiRequest();

    if (!request) {

      this.bdiError =
        'Selecione o método e preencha grupo, parcela e variável de todas as parcelas.';

      return;

    }

    this.isSaving = true;

    this.bdiService.createBdi(request)
      .pipe(
        finalize(() => {
          this.isSaving = false;
        })
      )
      .subscribe({

        next: bdi => {

          this.bdis = [
            ...this.bdis,
            bdi
          ];

          // Vindo do orçamento: volta para ele, que vincula o BDI criado.
          if (this.returnBudgetId) {

            this.returnToBudget(bdi.id);

            return;
          }

          this.router.navigate([
            '/bdi',
            bdi.id
          ]);

        },

        error: error => {

          console.error(error);

          this.bdiError =
            this.getApiErrorMessage(
              error,
              'Não foi possível criar o BDI.'
            );

        }

      });

  }

  updateBdi(): void {

    if (!this.selectedBdi) {
      return;
    }

    const request = this.buildBdiRequest();

    if (!request) {

      this.bdiError =
        'Selecione o método e preencha grupo, parcela e variável de todas as parcelas.';

      return;

    }

    this.isSaving = true;

    this.bdiService.updateBdi(
      this.selectedBdi.id,
      request
    )
    .pipe(
      finalize(() => {
        this.isSaving = false;
      })
    )
    .subscribe({

      next: bdi => {

        if (this.returnBudgetId) {

          this.returnToBudget();

          return;
        }

        this.selectedBdi = structuredClone(bdi);

        this.originalBdi = structuredClone(bdi);

        this.rows = bdi.quotas.map(
          quota => this.createRowFromQuota(quota)
        );

        this.bdis = this.bdis.map(item =>
          item.id === bdi.id ? bdi : item
        );

        this.calculate();

      },

      error: error => {

        console.error(error);

        this.bdiError =
          this.getApiErrorMessage(
            error,
            'Não foi possível atualizar o BDI.'
          );

      }

    });

  }

  deleteBdi(): void {

    if (!this.selectedBdi) {
      return;
    }

    const confirmed = window.confirm(
      `Confirma a exclusão do BDI "${this.selectedBdi.name}"?`
    );

    if (!confirmed) {
      return;
    }

    const id = this.selectedBdi.id;

    this.isDeleting = true;

    this.bdiService.deleteBdi(id)
      .pipe(
        finalize(() => {
          this.isDeleting = false;
        })
      )
      .subscribe({

          next: () => {

            this.bdis = this.bdis.filter(
              item => item.id !== id
            );

            if (this.returnBudgetId) {

              this.returnToBudget();

              return;
            }

            this.router.navigate(['/bdi']);

          },

        error: error => {

          console.error(error);

          this.bdiError =
            this.getApiErrorMessage(
              error,
              'Não foi possível excluir o BDI.'
            );

        }

      });

  }

  /**
   * Cancela a criação/edição: volta ao orçamento de origem,
   * quando houver, ou à consulta de BDIs.
   */
  cancel(): void {

    if (this.returnBudgetId) {

      this.returnToBudget();

      return;
    }

    this.router.navigate(['/bdi']);

  }


  /**
   * Volta para o orçamento de origem. Com `createdBdiId`, o
   * orçamento recebe o BDI recém-criado para vinculá-lo.
   */
  returnToBudget(createdBdiId?: number): void {

    if (!this.returnBudgetId) {
      return;
    }

    this.router.navigate(
      ['/orcamentos', this.returnBudgetId, 'bdi'],
      createdBdiId
        ? { queryParams: { bdi: createdBdiId } }
        : {}
    );

  }


  /**
   * Constrói as linhas da interface diretamente a partir
   * das quotas retornadas pelo budget-engine.
   */
  private loadRowsFromQuotas(): void {
    const quotas =
      this.selectedBdi?.quotas ?? [];

    this.rows = quotas.map(
      quota => this.createRowFromQuota(quota)
    );
  }


  /**
   * Transforma uma quota do budget-engine em uma
   * linha editável da interface.
   */
  private createRowFromQuota(
    quota: BdiQuota
  ): BdiRow {
    return {
      id: quota.id,
      group: quota.group,
      description: quota.description,
      variable: quota.variable,
      base: quota.base,
      parameter: Number(quota.percentage),
      pvPercent: 0,
      cdPercent: 0
    };
  }

  /**
   * Calcula a composição do BDI.
   *
   * A fórmula atual permanece preservada.
   * As quotas utilizadas como parâmetros são obtidas
   * exclusivamente das linhas carregadas do backend.
   */
  calculate(): void {
    this.refreshIdentifier();

    if (!this.selectedBdi || this.rows.length === 0) {
      this.resetCalculation();
      return;
    }

    // Uma digitação nova cancela o cálculo anterior (ver watchCalculations).
    this.calculationRequests.next(this.rows);
  }


  /**
   * O BDI é calculado no budget-engine, com a mesma fórmula que dá o
   * preço do orçamento. A tela só envia as parcelas e mostra o resultado.
   */
  private watchCalculations(): void {
    this.calculationRequests.pipe(
      debounceTime(250),
      switchMap(rows => {
        this.isCalculating = true;
        this.calculationError = null;

        return this.bdiService.calculateBdi(
          rows.map(row => ({
            id: row.id ?? null,
            group: row.group ?? '',
            description: row.description ?? '',
            percentage: String(Number(row.parameter) || 0)
          }))
        ).pipe(
          catchError((error: HttpErrorResponse) => {
            this.isCalculating = false;
            this.calculationError = this.getApiErrorMessage(
              error,
              'Não foi possível calcular o BDI.'
            );
            return EMPTY;
          })
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(result => {
      this.isCalculating = false;
      this.applyResult(result);
    });
  }


  /** Escreve o resultado do backend nas linhas (mesma ordem enviada). */
  private applyResult(result: BdiResult): void {
    this.pvOverCd = Number(result.pv_over_cd);
    this.bdiOverCd = Number(result.bdi_over_cd);
    this.bdiOverPv = Number(result.bdi_over_pv);

    this.rows.forEach((row, index) => {
      const quota = result.quotas[index];

      row.pvPercent = quota ? Number(quota.pv_percent) : 0;
      row.cdPercent = quota ? Number(quota.cd_percent) : 0;
    });

    this.refreshIdentifier();
  }


  /**
   * Retorna os totais agrupados dinamicamente pelo
   * valor de row.group.
   *
   * Nenhum grupo é conhecido previamente pelo componente.
   */
  get groupTotals(): BdiGroupTotal[] {
    const totals =
      new Map<string, BdiGroupTotal>();

    for (const row of this.rows) {
      const group =
        row.group?.trim();

      if (!group) {
        continue;
      }

      const existing =
        totals.get(group);

      if (existing) {
        existing.pvPercent +=
          row.pvPercent;

        existing.cdPercent +=
          row.cdPercent;

        continue;
      }

      totals.set(group, {
        group,
        pvPercent: row.pvPercent,
        cdPercent: row.cdPercent
      });
    }

    return Array.from(
      totals.values()
    );
  }


  /**
   * Total geral calculado diretamente sobre todas
   * as quotas.
   */
  get totalPv(): number {
    return this.rows.reduce(
      (total, row) =>
        total + row.pvPercent,
      0
    );
  }


  get totalCd(): number {
    return this.rows.reduce(
      (total, row) =>
        total + row.cdPercent,
      0
    );
  }


  formatNumber(
    value: number,
    digits = 2
  ): string {
    return value.toLocaleString(
      'pt-BR',
      {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
      }
    );
  }


  private resetCalculation(): void {
    this.rows = [];

    this.bdiOverPv = 0;
    this.bdiOverCd = 0;
    this.pvOverCd = 1;
  }
    
  private buildBdiRequest(): BdiCreateRequest | null {

    if (!this.selectedBdi) {
      return null;
    }

    this.refreshIdentifier();

    const slug = this.selectedBdi.slug;
    const methodId = this.selectedBdi.method?.id;

    if (!slug || !methodId) {
      return null;
    }

    // O identificador também é o nome do BDI.
    const name = slug;

    const quotas: BdiQuotaInput[] = [];

    for (const row of this.rows) {

      const group = row.group?.trim();
      const description = row.description?.trim();
      const variable = row.variable?.trim();

      if (!group || !description || !variable) {
        return null;
      }

      if (
        row.parameter === null ||
        row.parameter === undefined ||
        String(row.parameter).trim() === ''
      ) {
        return null;
      }

      const percentage = Number(row.parameter);

      if (!Number.isFinite(percentage) || percentage < 0) {
        return null;
      }

      if (row.base !== 'CD' && row.base !== 'PV') {
        return null;
      }

      quotas.push({
        group,
        description,
        percentage,
        variable,
        base: row.base
      });
    }

    return {
      name,
      slug,
      method_id: methodId,
      observation: this.selectedBdi.observation ?? '',
      quotas
    };
  }

  addQuota(): void {

    this.rows = [
      ...this.rows,
      {
        id: 0,
        group: '',
        description: '',
        variable: '',
        base: 'CD',
        parameter: 0,
        pvPercent: 0,
        cdPercent: 0
      }
    ];

  }

  removeQuota(index: number): void {

    this.rows = this.rows.filter(
      (_, currentIndex) => currentIndex !== index
    );

    this.calculate();

  }

  private getApiErrorMessage(
    error: HttpErrorResponse,
    fallback: string
  ): string {

    const apiError = error?.error;

    if (apiError?.message) {

      const details = apiError.details;

      if (details && typeof details === 'object') {

        const messages = Object.entries(details)
          .flatMap(([field, errors]) => {

            const values = Array.isArray(errors)
              ? errors
              : [errors];

            return values.map(
              message => `${field}: ${message}`
            );

          });

        if (messages.length > 0) {
          return `${apiError.message} ${messages.join('; ')}`;
        }
      }

      return apiError.message;
    }

    return apiError?.detail ?? fallback;
  }


}
