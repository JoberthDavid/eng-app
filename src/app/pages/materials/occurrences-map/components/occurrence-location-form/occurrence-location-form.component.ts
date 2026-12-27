import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  EventEmitter,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { catchError, debounceTime, map, of, switchMap } from 'rxjs';

import {
  OccurrenceNature,
  OccurrenceSupplier,
  SupplierLocation,
  SupplierLocationInput,
} from '../../../../../models/occurrence.models';
import { OccurrenceService } from '../../../../../services/occurrence.service';
import { MaterialService } from '../../../../../services/material.service';
import { apiErrorMessage } from '../../../../../core/api/api-error';
import { refreshView } from '../../../../../core/view/refresh-view';
import { IconComponent } from '../../../../../components/icon/icon.component';

export interface MapPoint {
  latitude: number;
  longitude: number;
}

/** Material escolhido para o local, pelo código SICRO. */
export interface LocationMaterialChoice {
  code: string;
  description: string;
  unit: string;
}

const UFS = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA',
  'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
];

/** "-15,65" ou "-15.65" → -15.65; vazio → null; inválido → NaN. */
export function coordinate(text: string): number | null {
  const value = text.trim().replace(',', '.');
  return value ? Number(value) : null;
}

/**
 * Cadastro e edição de um local de fornecimento (UC15): fornecedor,
 * endereço, coordenadas (digitadas ou pelo clique no mapa), naturezas e
 * materiais SICRO ofertados.
 */
@Component({
  selector: 'app-occurrence-location-form',
  imports: [IconComponent, ReactiveFormsModule],
  templateUrl: './occurrence-location-form.component.html',
  styleUrl: './occurrence-location-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OccurrenceLocationFormComponent implements OnInit, OnChanges {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly service = inject(OccurrenceService);
  private readonly materials = inject(MaterialService);
  private readonly destroyRef = inject(DestroyRef);

  /** Local em edição; null = novo local. */
  @Input()
  location: SupplierLocation | null = null;

  @Input()
  suppliers: OccurrenceSupplier[] = [];

  @Input()
  natures: OccurrenceNature[] = [];

  /** Novo local: fornecedor já escolhido (ex.: acabou de ser cadastrado na cotação). */
  @Input()
  initialSupplierId: number | null = null;

  /** Novo local: materiais já marcados (ex.: o material da cotação). */
  @Input()
  initialMaterials: LocationMaterialChoice[] = [];

  /** Há um mapa ao lado para marcar o ponto (tela de ocorrências). */
  @Input()
  withMap = true;

  /** Ponto marcado no mapa pelo pai. */
  @Input()
  point: MapPoint | null = null;

  @Output()
  pointChange = new EventEmitter<MapPoint | null>();

  @Output()
  saved = new EventEmitter<SupplierLocation>();

  @Output()
  cancelled = new EventEmitter<void>();

  readonly ufs = UFS;

  readonly form = new FormGroup({
    supplier: new FormControl<number | null>(null, Validators.required),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
    street: new FormControl('', { nonNullable: true }),
    number: new FormControl('', { nonNullable: true }),
    neighborhood: new FormControl('', { nonNullable: true }),
    municipality: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    state: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    postal_code: new FormControl('', { nonNullable: true }),
    latitude: new FormControl('', { nonNullable: true }),
    longitude: new FormControl('', { nonNullable: true }),
  });

  selectedNatures = new Set<number>();

  chosenMaterials: LocationMaterialChoice[] = [];

  readonly materialSearch = new FormControl('', { nonNullable: true });

  materialSuggestions: LocationMaterialChoice[] = [];

  searchingMaterials = false;

  saving = false;

  error = '';

  constructor() {
    this.materialSearch.valueChanges
      .pipe(
        map((term) => term.trim()),
        debounceTime(300),
        switchMap((term) => {
          if (term.length < 2) {
            this.searchingMaterials = false;
            return of([]);
          }
          this.searchingMaterials = true;
          return this.materials
            .search({ searchTerm: term, uf: '', referenceDate: '' }, 0, 30)
            .pipe(
              map((page) => uniqueMaterials(page.items)),
              catchError(() => of([])),
            );
        }),
        refreshView(this.cdr),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((suggestions) => {
        this.searchingMaterials = false;
        this.materialSuggestions = suggestions.filter(
          (item) => !this.chosenMaterials.some((chosen) => chosen.code === item.code),
        );
      });
  }

  get isNew(): boolean {
    return this.location === null;
  }

  get activeSuppliers(): OccurrenceSupplier[] {
    return this.suppliers.filter(
      (supplier) => supplier.active || supplier.id === this.location?.supplier,
    );
  }

  get coordinatesInvalid(): boolean {
    const latitude = coordinate(this.form.controls.latitude.value);
    const longitude = coordinate(this.form.controls.longitude.value);
    if ((latitude === null) !== (longitude === null)) {
      return true;
    }
    if (latitude === null || longitude === null) {
      return false;
    }
    return !(
      Number.isFinite(latitude) && Math.abs(latitude) <= 90 &&
      Number.isFinite(longitude) && Math.abs(longitude) <= 180
    );
  }

  ngOnInit(): void {
    const location = this.location;
    if (location) {
      this.form.reset({
        supplier: location.supplier,
        name: location.name,
        street: location.street ?? '',
        number: location.number ?? '',
        neighborhood: location.neighborhood ?? '',
        municipality: location.municipality,
        state: location.state,
        postal_code: location.postal_code ?? '',
        latitude: location.latitude === null ? '' : String(Number(location.latitude)),
        longitude: location.longitude === null ? '' : String(Number(location.longitude)),
      });
      this.selectedNatures = new Set(location.natures.map((nature) => nature.id));
      this.chosenMaterials = location.materials
        .filter((material) => material.active)
        .map(({ code, description, unit }) => ({ code, description, unit }));
    } else {
      this.form.controls.supplier.setValue(this.initialSupplierId);
      this.chosenMaterials = [...this.initialMaterials];
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    const supplier = changes['initialSupplierId'];
    if (supplier && !supplier.firstChange && this.isNew && this.initialSupplierId !== null) {
      this.form.controls.supplier.setValue(this.initialSupplierId);
    }
    const point = changes['point'];
    if (point && !point.firstChange && this.point) {
      // Clique no mapa: preenche as coordenadas.
      this.form.patchValue({
        latitude: String(this.point.latitude),
        longitude: String(this.point.longitude),
      });
    }
  }

  /** Coordenadas digitadas: o mapa mostra o ponto. */
  emitPoint(): void {
    const latitude = coordinate(this.form.controls.latitude.value);
    const longitude = coordinate(this.form.controls.longitude.value);
    this.pointChange.emit(
      latitude !== null && longitude !== null && !this.coordinatesInvalid
        ? { latitude, longitude }
        : null,
    );
  }

  toggleNature(id: number): void {
    if (this.selectedNatures.has(id)) {
      this.selectedNatures.delete(id);
    } else {
      this.selectedNatures.add(id);
    }
    this.selectedNatures = new Set(this.selectedNatures);
  }

  addMaterial(material: LocationMaterialChoice): void {
    this.chosenMaterials = [...this.chosenMaterials, material];
    this.materialSuggestions = [];
    this.materialSearch.setValue('', { emitEvent: false });
  }

  removeMaterial(code: string): void {
    this.chosenMaterials = this.chosenMaterials.filter((material) => material.code !== code);
  }

  submit(): void {
    if (this.form.invalid || this.coordinatesInvalid || this.saving) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const latitude = coordinate(value.latitude);
    const longitude = coordinate(value.longitude);
    const input: SupplierLocationInput = {
      supplier: Number(value.supplier),
      name: value.name.trim(),
      street: value.street.trim(),
      number: value.number.trim(),
      neighborhood: value.neighborhood.trim(),
      municipality: value.municipality.trim(),
      state: value.state,
      postal_code: value.postal_code.trim(),
      latitude: latitude === null ? null : latitude.toFixed(6),
      longitude: longitude === null ? null : longitude.toFixed(6),
      nature_ids: [...this.selectedNatures],
      material_codes: this.chosenMaterials.map((material) => material.code),
    };

    this.saving = true;
    this.error = '';
    const request = this.location
      ? this.service.updateLocation(this.location.id, input)
      : this.service.createLocation(input);

    request.pipe(refreshView(this.cdr)).subscribe({
      next: (location) => {
        this.saving = false;
        this.saved.emit(location);
      },
      error: (error: unknown) => {
        this.saving = false;
        this.error = apiErrorMessage(error);
      },
    });
  }
}

function uniqueMaterials(
  items: { code: string; description: string; unit: string }[],
): LocationMaterialChoice[] {
  const byCode = new Map<string, LocationMaterialChoice>();
  for (const { code, description, unit } of items) {
    if (!byCode.has(code)) {
      byCode.set(code, { code, description, unit });
    }
  }
  return [...byCode.values()].slice(0, 12);
}
