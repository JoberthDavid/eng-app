import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Observable, filter, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../../core/api/api-error';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';

import {
  ApiAsphaltCompositionKind,
  ApiAsphaltConfigInput,
  ApiAsphaltOwnItem,
  ApiAsphaltMaterial,
  ApiAsphaltOrigin,
  ApiAsphaltOriginPrice,
  ApiAsphaltProduct,
  ApiAsphaltRouteInput,
  ApiBudgetAnpMaterials,
  ApiBudgetAsphaltMaterials,
  ApiBudgetService,
  ApiQuantitySource,
  ApiTransportVia,
} from '../../../core/integrations/budget/budget-api.models';

import { BudgetApiService } from '../../../core/integrations/budget/budget-api.service';
import { QuotationService } from '../../../services/quotation.service';
import { IndexSeriesOption } from '../../../models/quotation.models';

import {
  VIAS,
  kmValue,
} from '../../budget-transports/budget-transports-page.component';
import { AuthService } from '../../../core/auth/auth.service';
import { formatNumber } from '../../../core/format/format';
import { refreshView } from '../../../core/view/refresh-view';

type KmField = 'km_ln' | 'km_rp' | 'km_pv' | 'km_fo';

type KmDraft = Record<KmField, string>;

/** Uma linha da tabela: um produto da ANP numa origem. */
export interface AsphaltRow {
  product: ApiAsphaltProduct;
  origin: ApiAsphaltOrigin;
  price: ApiAsphaltOriginPrice;
  first: boolean;
  span: number;
}

function kmText(value: string | undefined): string {
  const number = Number(value ?? 0);
  return number ? formatNumber(number, 0, 3, { grouping: false }) : '';
}

/** Decimal digitado com vírgula ou ponto; '' → null; inválido → undefined. */
export function decimalInput(
  text: string,
  min: number,
  max: number,
  places: number,
): string | null | undefined {
  const value = text.trim().replace(',', '.');
  if (!value) {
    return null;
  }
  if (!/^-?\d+(\.\d+)?$/.test(value)) {
    return undefined;
  }
  const number = Number(value);
  if (number < min || number > max) {
    return undefined;
  }
  return number.toFixed(places);
}

/**
 * "-19.97710, -44.09570" (como copiado de um mapa) → [lat, lon]. Exige ponto
 * decimal nos dois números, para não partir "-19,9" digitado com vírgula.
 */
export function coordinatePair(text: string): [string, string] | null {
  const match = /^\s*(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)\s*$/.exec(
    text,
  );
  return match ? [match[1], match[2]] : null;
}

function decimalText(value: string | null | undefined, places: number): string {
  return value === null || value === undefined || value === ''
    ? ''
    : formatNumber(Number(value), 0, places, { grouping: false });
}

/** "2023-05-01" → "05/2023". */
export function monthLabel(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const [year, month] = value.split('-');
  return `${month}/${year}`;
}

/**
 * Origem do transporte da composição auxiliar: a adotada; sem ela, a de
 * menor frete entre as que têm rota (a mesma regra do budget-engine).
 */
export function transportOrigin(product: ApiAsphaltProduct | undefined): ApiAsphaltOriginPrice | null {
  if (!product) {
    return null;
  }
  const adopted = product.origins.find((item) => item.adopted && item.freight_lines.length);
  if (adopted) {
    return adopted;
  }
  const withFreight = product.origins.filter((item) => item.freight_lines.length && item.freight !== null);
  if (!withFreight.length) {
    return null;
  }
  return withFreight.reduce((best, item) =>
    Number(item.freight) < Number(best.freight) ||
    (Number(item.freight) === Number(best.freight) && item.origin_id < best.origin_id)
      ? item
      : best,
  );
}

/**
 * Materiais asfálticos do orçamento (UC11): preço posto na obra de cada
 * produto da ANP por refinaria ou distribuidora. O usuário vincula cada
 * material asfáltico do SICRO a um produto da ANP (vínculo gravado no
 * orçamento); o material do SICRO vale o preço do produto vinculado. O budget-engine faz todas
 * as contas (preço ANP reajustado, ICMS "por dentro" da UF da origem e
 * BDI sobre preço e frete); a tela só escolhe o BDI e a série e informa os
 * km de cada origem até a obra.
 *
 * Abre por orcamentos/:budgetId/materiais-asfalticos ou
 * materiais-asfalticos?orcamento=<id>.
 */
/** Campos do transporte dos asfálticos por via. */
const TRANSPORT_VIAS = [
  { key: 'transport_ln', via: 'LN', label: 'leito natural' },
  { key: 'transport_rp', via: 'RP', label: 'revestimento primário' },
  { key: 'transport_pv', via: 'PV', label: 'rodovia pavimentada' },
  { key: 'transport_fo', via: 'FO', label: 'ferrovia' },
] as const;

@Component({
  selector: 'app-bituminous-materials',
  imports: [RouterLink, FormsModule],
  templateUrl: './bituminous-materials-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './bituminous-materials-page.component.scss',
})
export class BituminousMaterialsPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly auth = inject(AuthService);

  private readonly route = inject(ActivatedRoute);

  private readonly api = inject(BudgetApiService);

  private readonly quotations = inject(QuotationService);

  private readonly dialog = inject(ConfirmDialogService);

  readonly budgetId: number | null = (() => {
    const value = Number(
      this.route.snapshot.paramMap.get('budgetId') ??
        this.route.snapshot.queryParamMap.get('orcamento'),
    );
    return Number.isInteger(value) && value > 0 ? value : null;
  })();

  readonly vias = VIAS;

  readonly format = formatNumber;

  readonly monthLabel = monthLabel;

  readonly data = signal<ApiBudgetAsphaltMaterials | null>(null);

  readonly search = signal('');

  readonly onlyAdopted = signal(false);

  indexOptions: IndexSeriesOption[] = [];

  loading = true;

  loadError = '';

  saving = false;

  actionError = '';

  message = '';

  /** Formulário do BDI, série, destino, coordenadas da obra e fator. */
  config = {
    budget_bdi_id: '',
    adjustment_index_id: '',
    destination: '',
    latitude: '',
    longitude: '',
    route_factor: '',
    transport_ln: '',
    transport_rp: '',
    transport_pv: '',
    transport_fo: '',
  };

  /** Vias do transporte dos asfálticos (composição escolhida no orçamento). */
  readonly transportVias = TRANSPORT_VIAS;

  /** Descrição do SICRO do transporte gravado na via. */
  transportDescription(via: string): string {
    return this.data()?.transports?.find((item) => item.via === via)?.description ?? '';
  }

  /** km em edição, por origem. */
  drafts = new Map<number, KmDraft>();

  dirty = new Set<number>();

  /** Material com o detalhe do frete aberto: "código|origem". */
  expanded: string | null = null;

  readonly rows = computed<AsphaltRow[]>(() => {
    const data = this.data();
    if (!data) {
      return [];
    }
    const origins = new Map(data.origins.map((origin) => [origin.id, origin]));
    const term = this.search().trim().toLowerCase();
    const rows: AsphaltRow[] = [];

    for (const product of data.products ?? []) {
      let prices = product.origins.filter((price) =>
        origins.has(price.origin_id),
      );
      if (this.onlyAdopted()) {
        prices = prices.filter((price) => price.adopted);
      }
      if (term) {
        const materialMatch = `${product.name} ${product.sicro_codes.join(' ')}`
          .toLowerCase()
          .includes(term);
        prices = prices.filter((price) => {
          const origin = origins.get(price.origin_id) as ApiAsphaltOrigin;
          return (
            materialMatch ||
            `${origin.name} ${origin.municipality} ${origin.uf}`
              .toLowerCase()
              .includes(term)
          );
        });
      }
      prices.forEach((price, index) =>
        rows.push({
          product,
          origin: origins.get(price.origin_id) as ApiAsphaltOrigin,
          price,
          first: index === 0,
          span: prices.length,
        }),
      );
    }
    return rows;
  });

  readonly materialCount = computed(
    () => new Set(this.rows().map((row) => row.product.id)).size,
  );

  readonly adoptedCount = computed(
    () => this.rows().filter((row) => row.price.adopted).length,
  );

  ngOnInit(): void {
    this.quotations.indexOptions().pipe(refreshView(this.cdr)).subscribe({
      next: (options) => (this.indexOptions = options),
      error: () => (this.indexOptions = []),
    });
    this.load();
    this.loadLinks();
    this.loadServices();
  }

  /** Índice da página: rola até a seção sem trocar a rota e leva o foco. */
  scrollTo(event: Event, id: string): void {
    event.preventDefault();
    const target = document.getElementById(id);
    if (!target) {
      return;
    }
    target.setAttribute('tabindex', '-1');
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.focus({ preventScroll: true });
  }

  load(): void {
    if (!this.budgetId) {
      this.loading = false;
      return;
    }
    this.loading = true;
    this.loadError = '';
    this.api.getAsphaltMaterials(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (data) => {
        this.loading = false;
        this.apply(data);
      },
      error: (error) => {
        this.loading = false;
        this.loadError = apiErrorMessage(error);
      },
    });
  }

  // ==========================================================
  // ESTADO
  // ==========================================================

  get isFinalized(): boolean {
    return this.data()?.budget_status === 'FINALIZED';
  }

  /** Só consulta: orçamento finalizado ou grupo sem permissão de gravar (Revisor). */
  get readOnly(): boolean {
    return (
      this.isFinalized ||
      !this.auth.allows('budget-engine/atualizar-materiais-asfalticos')
    );
  }

  /** Substituir o material do SICRO pelo de preço calculado (Cotações). */
  get canSubstitute(): boolean {
    return !this.isFinalized && this.auth.allows('budget-engine/criar-substituicao-insumo');
  }

  /**
   * O material do SICRO passa a valer, em todo o orçamento, o preço
   * calculado aqui (ANP reajustada + ICMS), recalculado a cada cálculo.
   */
  substitute(material: ApiAsphaltMaterial): void {
    const budgetId = this.budgetId;
    if (!budgetId) {
      return;
    }
    this.run(
      this.api
        .createInputSubstitution(budgetId, {
          group: 'MA',
          source: 'ASPHALT',
          sicro_code: material.code,
          description: '',
        })
        .pipe(switchMap(() => this.api.getAsphaltMaterials(budgetId))),
      `${material.code} passa a valer o preço calculado em todas as composições do orçamento.`,
    );
  }

  backToSicro(material: ApiAsphaltMaterial): void {
    const budgetId = this.budgetId;
    const substitution = material.substitution;
    if (!budgetId || !substitution) {
      return;
    }
    this.dialog
      .confirm(`${material.code} volta ao preço do SICRO em todo o orçamento?`, {
        danger: true,
        confirmLabel: 'Voltar ao SICRO',
      })
      .pipe(filter(Boolean))
      .subscribe(() =>
        this.run(
          this.api
            .deleteInputSubstitution(substitution.id)
            .pipe(switchMap(() => this.api.getAsphaltMaterials(budgetId))),
          `${material.code} voltou ao preço do SICRO.`,
        ),
      );
  }

  // ==========================================================
  // COMPOSIÇÕES DE FORNECIMENTO E TRANSPORTE
  // ==========================================================

  readonly transportOrigin = transportOrigin;

  /** Produto da ANP vinculado ao material do SICRO. */
  productOf(material: ApiAsphaltMaterial | undefined): ApiAsphaltProduct | undefined {
    return material ? this.data()?.products?.find((item) => item.id === material.anp_product_id) : undefined;
  }

  /** Origem do transporte do material: a do produto da ANP vinculado. */
  materialTransport(material: ApiAsphaltMaterial | undefined): ApiAsphaltOriginPrice | null {
    return transportOrigin(this.productOf(material));
  }

  // ==========================================================
  // VÍNCULO MATERIAL DO SICRO → PRODUTO DA ANP
  // ==========================================================

  readonly links = signal<ApiBudgetAnpMaterials | null>(null);

  linksError = '';

  /** Produto escolhido por material do SICRO (id como texto; '' = sem vínculo). */
  linkDraft: Record<string, string> = {};

  get canLink(): boolean {
    return !this.isFinalized && this.auth.allows('budget-engine/gravar-materiais-anp-orcamento');
  }

  get linksDirty(): boolean {
    return (this.links()?.materials ?? []).some(
      (row) => (this.linkDraft[row.sicro_code] ?? '') !== String(row.anp_product_id ?? ''),
    );
  }

  /** Materiais sem produto escolhido e com sugestão do pricebook-engine. */
  get unlinkedWithSuggestion(): number {
    return (this.links()?.materials ?? []).filter(
      (row) => !this.linkDraft[row.sicro_code] && row.suggested_product_id,
    ).length;
  }

  loadLinks(): void {
    if (!this.budgetId) {
      return;
    }
    this.api.getAnpMaterials(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (data) => this.applyLinks(data),
      error: (error) => (this.linksError = apiErrorMessage(error)),
    });
  }

  /** Preenche (sem gravar) os materiais sem vínculo com o produto sugerido pelo pricebook-engine. */
  fillSuggestedLinks(): void {
    for (const row of this.links()?.materials ?? []) {
      if (!this.linkDraft[row.sicro_code] && row.suggested_product_id) {
        this.linkDraft[row.sicro_code] = String(row.suggested_product_id);
      }
    }
    this.message = '';
  }

  saveLinks(): void {
    const budgetId = this.budgetId;
    if (!budgetId || !this.linksDirty) {
      return;
    }
    const materials = (this.links()?.materials ?? []).map((row) => ({
      sicro_code: row.sicro_code,
      anp_product_id: this.linkDraft[row.sicro_code] ? Number(this.linkDraft[row.sicro_code]) : null,
    }));
    this.saving = true;
    this.actionError = '';
    this.message = '';
    this.api
      .saveAnpMaterials(budgetId, materials)
      .pipe(
        switchMap((links) => {
          this.applyLinks(links);
          return this.api.getAsphaltMaterials(budgetId);
        }),
        refreshView(this.cdr),
      )
      .subscribe({
        next: (data) => {
          this.saving = false;
          this.apply(data);
          this.message = 'Vínculos gravados: o cálculo usa os produtos da ANP vinculados.';
        },
        error: (error) => {
          this.saving = false;
          this.actionError = apiErrorMessage(error);
        },
      });
  }

  private applyLinks(data: ApiBudgetAnpMaterials): void {
    this.links.set(data);
    this.linksError = '';
    this.linkDraft = Object.fromEntries(
      data.materials.map((row) => [row.sicro_code, String(row.anp_product_id ?? '')]),
    );
  }

  /** Serviços do orçamento (carregados ao abrir o formulário). */
  services: ApiBudgetService[] | null = null;

  quantitySource: ApiQuantitySource | null = null;

  /** Formulário de composição aberto. */
  composeOpen = false;

  composeError = '';

  /** service: id do serviço ou 'new'. */
  composeForm: {
    material_code: string;
    kind: ApiAsphaltCompositionKind;
    service: string;
    description: string;
    unit: string;
    quantity: string;
    factor: string;
    budget_bdi_id: string;
  } = {
    material_code: '',
    kind: 'ACQUISITION',
    service: '',
    description: '',
    unit: '',
    quantity: '',
    factor: '1',
    budget_bdi_id: '',
  };

  readonly compositionKinds: { kind: ApiAsphaltCompositionKind; label: string }[] = [
    { kind: 'ACQUISITION', label: 'Aquisição' },
    { kind: 'TRANSPORT', label: 'Transporte' },
  ];

  get canCompose(): boolean {
    return !this.isFinalized && this.auth.allows('budget-engine/criar-composicoes-materiais-asfalticos');
  }

  get fromPlans(): boolean {
    return this.quantitySource === 'WORK_PLANS';
  }

  /** Onde a composição principal aparece: o plano de trabalho ou o orçamento. */
  get structureLink(): (string | number)[] {
    return this.fromPlans
      ? ['/orcamentos', this.budgetId ?? 0, 'planos-trabalho']
      : ['/orcamentos', this.budgetId ?? 0];
  }

  originName(originId: number): string {
    return this.data()?.origins.find((origin) => origin.id === originId)?.name ?? `Origem ${originId}`;
  }

  serviceLabel(serviceId: number): string {
    const service = this.services?.find((item) => item.id === serviceId);
    return service ? `${service.label} - ${service.description}` : `serviço ${serviceId}`;
  }

  /** Composições próprias do material, na ordem aquisição, transporte e a antiga principal. */
  ownEntries(material: ApiAsphaltMaterial): { key: string; label: string; item: ApiAsphaltOwnItem }[] {
    const own = material.own_composition;
    if (!own) {
      return [];
    }
    const entries = [
      { key: 'acquisition', label: 'aquisição', item: own.acquisition },
      { key: 'transport', label: own.origin_name ? `transporte, ${own.origin_name}` : 'transporte', item: own.transport },
      { key: 'combined', label: 'fornecimento e transporte, anterior', item: own.combined },
    ];
    return entries.filter((entry): entry is { key: string; label: string; item: ApiAsphaltOwnItem } => !!entry.item);
  }

  /** Material escolhido no formulário. */
  get composeMaterial(): ApiAsphaltMaterial | undefined {
    return this.data()?.materials.find((item) => item.code === this.composeForm.material_code);
  }

  /** Nome fixo da composição: "Aquisição de " ou "Transporte de " + descrição do material. */
  compositionName(kind: ApiAsphaltCompositionKind, material?: ApiAsphaltMaterial): string {
    if (!material) {
      return '';
    }
    return `${kind === 'ACQUISITION' ? 'Aquisição de' : 'Transporte de'} ${material.description}`;
  }

  openCompose(material?: ApiAsphaltMaterial, kind: ApiAsphaltCompositionKind = 'ACQUISITION'): void {
    this.composeOpen = true;
    this.composeError = '';
    this.composeForm = {
      material_code: material?.code ?? '',
      kind,
      service: '',
      description: '',
      unit: '',
      quantity: '',
      factor: '1',
      budget_bdi_id: '',
    };
    this.composeChanged();
    this.loadServices();
  }

  /** Material ou tipo mudou: o serviço novo sugere o nome e a unidade da composição. */
  composeChanged(): void {
    const material = this.composeMaterial;
    this.composeForm.description = this.compositionName(this.composeForm.kind, material);
    this.composeForm.unit = this.composeForm.kind === 'TRANSPORT' ? 't' : (material?.unit ?? '');
  }

  cancelCompose(): void {
    this.composeOpen = false;
    this.composeError = '';
  }

  /**
   * Cria (ou atualiza) "Aquisição de <material>" (o material) ou
   * "Transporte de <material>" (o frete da origem adotada) e a põe no
   * serviço com o fator e o BDI escolhidos.
   */
  submitCompose(): void {
    const budgetId = this.budgetId;
    if (!budgetId) {
      return;
    }
    const form = this.composeForm;
    const material = this.composeMaterial;
    const factor = decimalInput(form.factor, 0.000001, 1e9, 6);
    const isNew = form.service === 'new';
    if (!material) {
      this.composeError = 'Escolha o material.';
      return;
    }
    if (form.kind === 'TRANSPORT' && !this.materialTransport(material)) {
      this.composeError = `${material.code} não tem transporte calculado: informe os km de uma origem.`;
      return;
    }
    if (!form.service) {
      this.composeError = 'Escolha o serviço ou crie um novo.';
      return;
    }
    if (!form.budget_bdi_id) {
      this.composeError = 'Escolha o BDI da composição.';
      return;
    }
    if (!factor) {
      this.composeError = 'Informe o fator (maior que zero).';
      return;
    }
    const quantity = isNew && !this.fromPlans ? decimalInput(form.quantity || '0', 0, 1e12, 6) : '0';
    if (isNew && (!form.description.trim() || !form.unit.trim())) {
      this.composeError = 'Informe a descrição e a unidade do serviço novo.';
      return;
    }
    if (quantity === undefined) {
      this.composeError = 'Quantidade do serviço inválida.';
      return;
    }
    this.composeError = '';
    this.saving = true;
    this.actionError = '';
    this.message = '';
    this.api
      .createAsphaltCompositions(budgetId, {
        material_code: material.code,
        kind: form.kind,
        factor,
        budget_bdi_id: Number(form.budget_bdi_id),
        ...(isNew
          ? {
              new_service: {
                description: form.description.trim(),
                unit: form.unit.trim(),
                quantity: quantity ?? '0',
              },
            }
          : { service_id: Number(form.service) }),
      })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (data) => {
          this.saving = false;
          this.composeOpen = false;
          this.apply(data);
          const created = data.created;
          this.message = created
            ? [
                `Composição ${created.code} (${created.description}) gravada; está no ` +
                  `${this.fromPlans ? 'plano de trabalho' : 'orçamento'}.`,
                ...created.warnings,
              ].join(' ')
            : 'Composição gravada.';
          // Serviço novo: recarrega a lista.
          if (isNew) {
            this.services = null;
          }
          this.loadServices();
        },
        error: (error) => {
          this.saving = false;
          this.composeError = apiErrorMessage(error);
        },
      });
  }

  private loadServices(): void {
    if (!this.budgetId || this.services) {
      return;
    }
    this.api.getBudget(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (budget) => {
        this.services = budget.services;
        this.quantitySource = budget.quantity_source ?? null;
      },
      error: (error) => (this.composeError = apiErrorMessage(error)),
    });
  }

  get configDirty(): boolean {
    const current = this.data()?.config;
    if (!current) {
      return false;
    }
    const same = (typed: string | null | undefined, saved: string | null) =>
      typed === undefined
        ? false
        : (typed === null ? null : Number(typed)) ===
          (saved === null ? null : Number(saved));
    return (
      this.config.budget_bdi_id !== String(current.budget_bdi_id ?? '') ||
      this.config.adjustment_index_id !==
        String(current.adjustment_index_id ?? '') ||
      this.config.destination.trim() !== current.destination ||
      !same(this.latitude, current.destination_latitude) ||
      !same(this.longitude, current.destination_longitude) ||
      !same(this.routeFactor ?? '1.30', current.route_factor) ||
      TRANSPORT_VIAS.some(
        ({ key }) => this.config[key].trim() !== (current[key] ?? ''),
      )
    );
  }

  get latitude(): string | null | undefined {
    return decimalInput(this.config.latitude, -90, 90, 6);
  }

  get longitude(): string | null | undefined {
    return decimalInput(this.config.longitude, -180, 180, 6);
  }

  get routeFactor(): string | null | undefined {
    return decimalInput(this.config.route_factor, 1, 3, 2);
  }

  /** Mensagem de erro das coordenadas/fator, ou ''. */
  get configInvalid(): string {
    if (this.latitude === undefined) {
      return 'Latitude inválida (entre -90 e 90).';
    }
    if (this.longitude === undefined) {
      return 'Longitude inválida (entre -180 e 180).';
    }
    if ((this.latitude === null) !== (this.longitude === null)) {
      return 'Informe latitude e longitude juntas.';
    }
    if (this.routeFactor === undefined) {
      return 'Fator de sinuosidade entre 1,00 e 3,00.';
    }
    const transport = TRANSPORT_VIAS.find(
      ({ key }) => !/^(\d{7})?$/.test(this.config[key].trim()),
    );
    if (transport) {
      return `Transporte (${transport.label}): código do SICRO com 7 dígitos.`;
    }
    return '';
  }

  /** Colar "lat, lon" no campo da latitude preenche os dois. */
  latitudeChanged(text: string): void {
    const pair = coordinatePair(text);
    if (pair) {
      this.config.latitude = pair[0].replace('.', ',');
      this.config.longitude = pair[1].replace('.', ',');
    }
  }

  /** Há origens com sugestão de km (obra e origem com coordenadas). */
  get hasSuggestions(): boolean {
    return (this.data()?.origins ?? []).some((origin) => origin.suggested_km);
  }

  /** Origens com sugestão e ainda sem km em nenhuma via. */
  get emptyWithSuggestion(): ApiAsphaltOrigin[] {
    return (this.data()?.origins ?? []).filter((origin) => {
      if (!origin.suggested_km) {
        return false;
      }
      const draft = this.draft(origin);
      return VIAS.every(({ via }) => !Number(kmValue(draft[this.kmField(via)]) ?? 0));
    });
  }

  suggestionTitle(origin: ApiAsphaltOrigin): string {
    return (
      `${formatNumber(origin.straight_km, 1)} km em linha reta × ` +
      `${formatNumber(this.data()?.config.route_factor, 2)} (fator de sinuosidade)`
    );
  }

  /** Põe a sugestão na via pavimentada da origem (não grava). */
  useSuggestion(origin: ApiAsphaltOrigin): void {
    if (!origin.suggested_km) {
      return;
    }
    this.draft(origin).km_pv = kmText(origin.suggested_km);
    this.touch(origin);
  }

  fillEmptyWithSuggestions(): void {
    this.emptyWithSuggestion.forEach((origin) => this.useSuggestion(origin));
  }

  kmField(via: ApiTransportVia): KmField {
    return `km_${via.toLowerCase()}` as KmField;
  }

  draft(origin: ApiAsphaltOrigin): KmDraft {
    let draft = this.drafts.get(origin.id);
    if (!draft) {
      draft = {
        km_ln: kmText(origin.km_ln),
        km_rp: kmText(origin.km_rp),
        km_pv: kmText(origin.km_pv),
        km_fo: kmText(origin.km_fo),
      };
      this.drafts.set(origin.id, draft);
    }
    return draft;
  }

  kmInvalid(origin: ApiAsphaltOrigin, via: ApiTransportVia): boolean {
    return kmValue(this.draft(origin)[this.kmField(via)]) === null;
  }

  touch(origin: ApiAsphaltOrigin): void {
    this.dirty.add(origin.id);
    this.message = '';
  }

  get invalidDrafts(): boolean {
    for (const id of this.dirty) {
      const draft = this.drafts.get(id);
      if (
        draft &&
        VIAS.some(({ via }) => kmValue(draft[this.kmField(via)]) === null)
      ) {
        return true;
      }
    }
    return false;
  }

  materialsOf(origin: ApiAsphaltOrigin): string {
    return origin.material_codes.length
      ? origin.material_codes.join(', ')
      : 'Todos';
  }

  totalKm(price: ApiAsphaltOriginPrice): string {
    return price.freight_lines
      .reduce((sum, line) => sum + Number(line.km), 0)
      .toString();
  }

  rowKey(row: AsphaltRow): string {
    return `${row.product.id}|${row.origin.id}`;
  }

  toggle(row: AsphaltRow): void {
    const key = this.rowKey(row);
    this.expanded = this.expanded === key ? null : key;
  }

  updateSearch(value: string): void {
    this.search.set(value);
  }

  clearSearch(): void {
    this.search.set('');
  }

  // ==========================================================
  // AÇÕES
  // ==========================================================

  saveConfig(): void {
    if (!this.budgetId || !this.configDirty || this.configInvalid) {
      return;
    }
    const changes: ApiAsphaltConfigInput = {
      budget_bdi_id: this.config.budget_bdi_id
        ? Number(this.config.budget_bdi_id)
        : null,
      adjustment_index_id: this.config.adjustment_index_id
        ? Number(this.config.adjustment_index_id)
        : null,
      destination: this.config.destination.trim(),
      destination_latitude: this.latitude ?? null,
      destination_longitude: this.longitude ?? null,
      route_factor: this.routeFactor ?? '1.30',
      ...Object.fromEntries(
        TRANSPORT_VIAS.map(({ key }) => [key, this.config[key].trim()]),
      ),
    };
    this.run(
      this.api.updateAsphaltConfig(this.budgetId, changes),
      'Parâmetros gravados.',
    );
  }

  saveRoutes(): void {
    if (!this.budgetId || this.dirty.size === 0 || this.invalidDrafts) {
      return;
    }
    const routes: ApiAsphaltRouteInput[] = [...this.dirty].map((id) => {
      const draft = this.drafts.get(id) as KmDraft;
      return {
        origin_id: id,
        km_ln: kmValue(draft.km_ln) as string,
        km_rp: kmValue(draft.km_rp) as string,
        km_pv: kmValue(draft.km_pv) as string,
        km_fo: kmValue(draft.km_fo) as string,
      };
    });
    this.run(
      this.api.saveAsphaltRoutes(this.budgetId, routes),
      `Distâncias de ${routes.length} origem(ns) gravadas.`,
    );
  }

  private run(
    request: Observable<ApiBudgetAsphaltMaterials>,
    message: string,
  ): void {
    this.saving = true;
    this.actionError = '';
    this.message = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (data) => {
        this.saving = false;
        this.apply(data);
        this.message = message;
      },
      error: (error) => {
        this.saving = false;
        this.actionError = apiErrorMessage(error);
      },
    });
  }

  private apply(data: ApiBudgetAsphaltMaterials): void {
    this.data.set(data);
    this.config = {
      budget_bdi_id: String(data.config.budget_bdi_id ?? ''),
      adjustment_index_id: String(data.config.adjustment_index_id ?? ''),
      destination: data.config.destination,
      latitude: decimalText(data.config.destination_latitude, 6),
      longitude: decimalText(data.config.destination_longitude, 6),
      route_factor: decimalText(data.config.route_factor, 2),
      transport_ln: data.config.transport_ln ?? '',
      transport_rp: data.config.transport_rp ?? '',
      transport_pv: data.config.transport_pv ?? '',
      transport_fo: data.config.transport_fo ?? '',
    };
    this.drafts.clear();
    this.dirty.clear();
  }
}
