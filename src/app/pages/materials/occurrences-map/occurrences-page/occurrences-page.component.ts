import {
  Component,
  OnDestroy,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { forkJoin, Subscription } from 'rxjs';

import {
  OccurrenceMaterial,
  OccurrenceNature,
  OccurrenceSupplier,
  SupplierLocation,
} from '../../../../models/occurrence.models';

import { OccurrenceService } from '../../../../services/occurrence.service';

import { OccurrencesMapComponent } from '../occurrences-map.component';
import {
  MapPoint,
  OccurrenceLocationFormComponent,
} from '../components/occurrence-location-form/occurrence-location-form.component';
import { OccurrenceSuppliersPanelComponent } from '../components/occurrence-suppliers-panel/occurrence-suppliers-panel.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../../core/dialog/confirm-dialog.service';
import { apiErrorMessage } from '../../../../core/api/api-error';

import {
  OccurrenceLocationsListComponent,
  OccurrenceLocationFilters,
} from '../components/occurrence-locations-list/occurrence-locations-list.component';
import { refreshView } from '../../../../core/view/refresh-view';
import { IconComponent } from '../../../../components/icon/icon.component';

@Component({
  selector: 'app-occurrences-page',
  imports: [IconComponent, 
    OccurrencesMapComponent,
    OccurrenceLocationsListComponent,
    OccurrenceLocationFormComponent,
    OccurrenceSuppliersPanelComponent,
  ],
  templateUrl: './occurrences-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './occurrences-page.component.scss',
})
export class OccurrencesPageComponent implements OnInit, OnDestroy {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly service = inject(OccurrenceService);

  private readonly auth = inject(AuthService);

  private readonly dialog = inject(ConfirmDialogService);

  /** O Revisor só consulta: os botões de gravação somem. */
  readonly canCreateLocation = this.auth.can('budget-engine/criar-local');

  readonly canEditLocation = this.auth.can('budget-engine/atualizar-local');

  readonly canDeactivateLocation = this.auth.can('budget-engine/desativar-local');

  readonly canCreateSupplier = this.auth.can('budget-engine/criar-fornecedor');

  readonly canEditSupplier = this.auth.can('budget-engine/atualizar-fornecedor');

  readonly canDeactivateSupplier = this.auth.can('budget-engine/desativar-fornecedor');

  /**
   * Formulário de local aberto: `location` null = novo local. Enquanto
   * ele está aberto, o clique no mapa marca as coordenadas.
   */
  locationForm: { location: SupplierLocation | null } | null = null;

  /** Ponto marcado no mapa para o formulário. */
  pickedPoint: MapPoint | null = null;

  /** Naturezas cadastradas (pedreira, areal...), para o formulário. */
  natureOptions: OccurrenceNature[] = [];

  notice = '';

  actionError = '';

  private dataSubscription?: Subscription;

  /**
   * Dados originais recebidos do Manifold.
   */
  locations: SupplierLocation[] = [];
  filteredLocations: SupplierLocation[] = [];
  suppliers: OccurrenceSupplier[] = [];

  /**
   * Estado da consulta.
   */
  loading = true;

  errorMessage: string | null = null;

  /**
   * Estado dos filtros compartilhados.
   */
  searchTerm = '';

  selectedState = '';

  selectedMunicipality = '';

  selectedSupplier = '';

  selectedMaterial = '';

  selectedNature = '';

  selectedStatus = 'all';

  /**
   * Controle da seleção entre mapa e tabela.
   */
  selectedLocationId: number | null = null;

  ngOnInit(): void {
    this.loadData();
  }

  ngOnDestroy(): void {
    this.dataSubscription?.unsubscribe();
  }

  /**
   * Consulta locais e fornecedores pelo Manifold.
   */
  private loadData(): void {
    this.dataSubscription?.unsubscribe();
    this.loading = true;
    this.errorMessage = null;

    this.dataSubscription = forkJoin({
      locations: this.service.getLocations(),
      suppliers: this.service.getSuppliers(),
    }).pipe(refreshView(this.cdr)).subscribe({
      next: ({ locations, suppliers }) => {
        this.locations = locations;
        this.suppliers = suppliers;

        this.updateFilteredLocations();

        this.loading = false;
      },

      error: (error) => {
        console.error('Erro ao carregar ocorrências:', error);

        this.errorMessage =
          'Não foi possível carregar os locais e fornecedores.';

        this.loading = false;
      },
    });
  }

  private updateFilteredLocations(): void {
    const search = this.searchTerm.trim().toLocaleLowerCase('pt-BR');

    this.filteredLocations = this.locations.filter((location) => {
      const supplier = this.getSupplier(location.supplier);
      const address = this.getAddress(location);

      const searchableText = [
        location.name,
        location.municipality,
        location.state,
        address,
        supplier?.legal_name,
        supplier?.trade_name,
        supplier?.cnpj,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('pt-BR');

      if (search && !searchableText.includes(search)) {
        return false;
      }

      if (this.selectedState && location.state !== this.selectedState) {
        return false;
      }

      if (
        this.selectedMunicipality &&
        location.municipality !== this.selectedMunicipality
      ) {
        return false;
      }

      if (
        this.selectedSupplier &&
        location.supplier !== Number(this.selectedSupplier)
      ) {
        return false;
      }

      if (
        this.selectedMaterial &&
        !location.materials?.some(
          (material) => material.id === Number(this.selectedMaterial),
        )
      ) {
        return false;
      }

      if (
        this.selectedNature &&
        !location.natures?.some(
          (nature) => nature.id === Number(this.selectedNature),
        )
      ) {
        return false;
      }

      if (this.selectedStatus === 'active' && !location.active) {
        return false;
      }

      if (this.selectedStatus === 'inactive' && location.active) {
        return false;
      }

      return true;
    });
  }

  /**
   * Indicadores gerais.
   */
  get totalLocations(): number {
    return this.locations.length;
  }

  get activeLocations(): number {
    return this.locations.filter((location) => location.active).length;
  }

  get georeferencedLocations(): number {
    return this.locations.filter((location) => this.hasCoordinates(location))
      .length;
  }

  get withoutCoordinates(): number {
    return this.totalLocations - this.georeferencedLocations;
  }

  get totalSuppliers(): number {
    return this.suppliers.length;
  }

  get activeSuppliers(): number {
    return this.suppliers.filter((supplier) => supplier.active).length;
  }

  /**
   * Opções dos filtros.
   */
  get states(): string[] {
    return [
      ...new Set(
        this.locations.map((location) => location.state).filter(Boolean),
      ),
    ].sort();
  }

  get municipalities(): string[] {
    return [
      ...new Set(
        this.locations
          .filter(
            (location) =>
              !this.selectedState || location.state === this.selectedState,
          )
          .map((location) => location.municipality)
          .filter(Boolean),
      ),
    ].sort();
  }

  get materials(): OccurrenceMaterial[] {
    const map = new Map<number, OccurrenceMaterial>();

    this.locations.forEach((location) => {
      location.materials?.forEach((material) => {
        map.set(material.id, material);
      });
    });

    return [...map.values()].sort((a, b) =>
      a.description.localeCompare(b.description),
    );
  }

  get natures(): OccurrenceNature[] {
    const map = new Map<number, OccurrenceNature>();

    this.locations.forEach((location) => {
      location.natures?.forEach((nature) => {
        map.set(nature.id, nature);
      });
    });

    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Localiza um fornecedor.
   */
  getSupplier(supplierId: number): OccurrenceSupplier | undefined {
    return this.suppliers.find((supplier) => supplier.id === supplierId);
  }

  /**
   * Formata o endereço de um local.
   */
  getAddress(location: SupplierLocation): string {
    return [
      location.street,
      location.number,
      location.complement,
      location.neighborhood,
    ]
      .filter(Boolean)
      .join(', ');
  }

  /**
   * Verifica coordenadas geográficas válidas.
   */
  hasCoordinates(location: SupplierLocation): boolean {
    const latitude = Number(location.latitude);
    const longitude = Number(location.longitude);

    return (
      location.latitude !== null &&
      location.longitude !== null &&
      location.latitude !== '' &&
      location.longitude !== '' &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180
    );
  }

  /**
   * Recebe alterações dos filtros da listagem.
   */
  onFiltersChange(filters: OccurrenceLocationFilters): void {
    this.searchTerm = filters.searchTerm;
    this.selectedState = filters.selectedState;
    this.selectedMunicipality = filters.selectedMunicipality;
    this.selectedSupplier = filters.selectedSupplier;
    this.selectedMaterial = filters.selectedMaterial;
    this.selectedNature = filters.selectedNature;
    this.selectedStatus = filters.selectedStatus;

    this.updateFilteredLocations();
    this.validateSelectedLocation();
  }

  /**
   * Recebe seleção originada na tabela.
   */
  onLocationSelected(location: SupplierLocation): void {
    this.selectedLocationId = location.id;
  }

  /**
   * Recebe seleção originada no mapa.
   */
  onMarkerSelected(locationId: number): void {
    this.selectedLocationId = locationId;
  }

  /** Abre o formulário de local (novo ou edição). */
  openLocationForm(location: SupplierLocation | null = null): void {
    this.locationForm = { location };
    this.pickedPoint =
      location && this.hasCoordinates(location)
        ? {
            latitude: Number(location.latitude),
            longitude: Number(location.longitude),
          }
        : null;
    this.notice = '';
    this.actionError = '';
    if (location) {
      this.selectedLocationId = location.id;
    }
    if (this.natureOptions.length === 0) {
      this.service
        .getNatures()
        .pipe(refreshView(this.cdr))
        .subscribe({
          next: (natures) => (this.natureOptions = natures),
          error: () => (this.natureOptions = []),
        });
    }
  }

  closeLocationForm(): void {
    this.locationForm = null;
    this.pickedPoint = null;
  }

  onPointPicked(point: MapPoint): void {
    this.pickedPoint = point;
  }

  /** Coordenadas digitadas no formulário: o mapa acompanha. */
  onFormPoint(point: MapPoint | null): void {
    this.pickedPoint = point;
  }

  onLocationSaved(location: SupplierLocation): void {
    const isNew = this.locationForm?.location === null;
    this.closeLocationForm();
    this.notice = isNew
      ? `Local ${location.name} cadastrado.`
      : `Local ${location.name} alterado.`;
    this.selectedLocationId = location.id;
    this.loadData();
  }

  deactivateLocation(location: SupplierLocation): void {
    this.dialog.confirmThen(
      `Desativar o local ${location.name}? Ele sai das novas cotações e rotas; as antigas ficam como estão.`,
      () => {
        this.actionError = '';
        this.service
          .deactivateLocation(location.id)
          .pipe(refreshView(this.cdr))
          .subscribe({
            next: () => {
              this.notice = `Local ${location.name} desativado.`;
              this.loadData();
            },
            error: (error: unknown) => {
              this.actionError = apiErrorMessage(error);
            },
          });
      },
      { confirmLabel: 'Desativar', view: this.cdr },
    );
  }

  onSuppliersChanged(): void {
    this.loadData();
  }

  /**
   * Limpa a seleção caso ela deixe de pertencer
   * ao conjunto de locais filtrados.
   */
  private validateSelectedLocation(): void {
    if (this.selectedLocationId === null) {
      return;
    }

    const stillVisible = this.filteredLocations.some(
      (location) => location.id === this.selectedLocationId,
    );

    if (!stillVisible) {
      this.selectedLocationId = null;
    }
  }
}
