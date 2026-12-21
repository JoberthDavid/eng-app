import {
  Component,
  EventEmitter,
  Input,
  Output,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { of } from 'rxjs';

import { OccurrencesPageComponent } from './occurrences-page.component';
import { OccurrencesMapComponent } from '../occurrences-map.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../../core/dialog/confirm-dialog.service';
import { integrationUrl } from '../../../../core/api/api-url';
import { MaterialService } from '../../../../services/material.service';
import {
  OccurrenceSupplier,
  SupplierLocation,
} from '../../../../models/occurrence.models';

/** O Leaflet fica fora: o mapa vira um stub com as mesmas entradas. */
@Component({ selector: 'app-occurrences-map', template: '' })
class MapStubComponent {
  @Input() locations: SupplierLocation[] = [];
  @Input() suppliers: OccurrenceSupplier[] = [];
  @Input() selectedLocationId: number | null = null;
  @Input() loading = false;
  @Input() errorMessage: string | null = null;
  @Input() picking = false;
  @Input() pickedPoint: { latitude: number; longitude: number } | null = null;
  @Output() locationSelected = new EventEmitter<number>();
  @Output() pointPicked = new EventEmitter<{ latitude: number; longitude: number }>();
}

const url = (operation: string) => integrationUrl('budget-engine', operation);

const SUPPLIER: OccurrenceSupplier = {
  id: 1,
  legal_name: 'Mineração Norte Ltda',
  trade_name: 'Pedreira Norte',
  cnpj: null,
  phone: null,
  email: null,
  legal_representative: null,
  representative_email: null,
  representative_phone: null,
  active: true,
  created_at: '',
  updated_at: '',
};

const LOCATION: SupplierLocation = {
  id: 9,
  supplier: 1,
  name: 'Pedreira Norte',
  street: null,
  number: null,
  complement: null,
  neighborhood: null,
  municipality: 'Sobradinho',
  state: 'DF',
  postal_code: null,
  latitude: '-15.650000',
  longitude: '-47.790000',
  source: 'MANUAL',
  external_reference: null,
  active: true,
  materials: [],
  natures: [],
  created_at: '',
  updated_at: '',
};

describe('OccurrencesPageComponent', () => {
  let fixture: ComponentFixture<OccurrencesPageComponent>;
  let http: HttpTestingController;

  const text = (): string => fixture.nativeElement.textContent;
  const element = (selector: string): HTMLElement =>
    fixture.nativeElement.querySelector(selector);
  const map = (): MapStubComponent =>
    fixture.debugElement.query((node) => node.componentInstance instanceof MapStubComponent)
      .componentInstance;

  function create(permissions: string[]): void {
    TestBed.configureTestingModule({
      imports: [OccurrencesPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: MaterialService, useValue: { search: () => of({ items: [], total: 0 }) } },
      ],
    });
    TestBed.overrideComponent(OccurrencesPageComponent, {
      remove: { imports: [OccurrencesMapComponent] },
      add: { imports: [MapStubComponent] },
    });
    TestBed.inject(AuthService).user.set({
      id: '1',
      email: 'user@example.com',
      is_active: true,
      is_superuser: false,
      permissions,
    } as never);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OccurrencesPageComponent);
    fixture.detectChanges();
    flushData();
  }

  function flushData(locations = [LOCATION]): void {
    http.expectOne(url('listar-locais')).flush(locations);
    http.expectOne(url('listar-fornecedores')).flush([SUPPLIER]);
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  const READ = [
    'budget-engine/listar-locais',
    'budget-engine/listar-fornecedores',
  ];
  const WRITE = [
    ...READ,
    'budget-engine/listar-naturezas',
    'budget-engine/criar-local',
    'budget-engine/atualizar-local',
    'budget-engine/desativar-local',
    'budget-engine/criar-fornecedor',
    'budget-engine/atualizar-fornecedor',
    'budget-engine/desativar-fornecedor',
  ];

  it('Revisor só consulta locais e fornecedores', () => {
    create(READ);
    expect(text()).toContain('Pedreira Norte');
    expect(element('[data-testid="new-location"]')).toBeNull();
    expect(element('[data-testid="new-supplier"]')).toBeNull();
    expect(element('[data-testid="edit-location-9"]')).toBeNull();
    expect(map().picking).toBeFalse();
  });

  it('novo local: o clique no mapa marca as coordenadas e a lista recarrega', () => {
    create(WRITE);
    element('[data-testid="new-location"]').click();
    fixture.detectChanges();
    http
      .expectOne(url('listar-naturezas'))
      .flush([{ id: 1, code: 'pedreira', name: 'Pedreira' }]);
    fixture.detectChanges();

    expect(map().picking).toBeTrue();
    expect(element('app-occurrence-location-form')).not.toBeNull();
    expect(element('[data-testid="new-location"]')).toBeNull();

    map().pointPicked.emit({ latitude: -15.7, longitude: -47.8 });
    fixture.detectChanges();
    expect(map().pickedPoint).toEqual({ latitude: -15.7, longitude: -47.8 });
    expect((element('#location-latitude') as HTMLInputElement).value).toBe('-15.7');

    const page = fixture.componentInstance;
    page.onLocationSaved({ ...LOCATION, id: 10, name: 'Areal do Rio' });
    fixture.detectChanges();
    flushData([LOCATION, { ...LOCATION, id: 10, name: 'Areal do Rio' }]);
    expect(text()).toContain('Local Areal do Rio cadastrado.');
    expect(map().picking).toBeFalse();
    expect(element('app-occurrence-location-form')).toBeNull();
  });

  it('editar abre o formulário com o ponto do local', () => {
    create(WRITE);
    element('[data-testid="edit-location-9"]').click();
    fixture.detectChanges();
    http.expectOne(url('listar-naturezas')).flush([]);
    fixture.detectChanges();
    expect(map().pickedPoint).toEqual({ latitude: -15.65, longitude: -47.79 });
    expect((element('#location-name') as HTMLInputElement).value).toBe('Pedreira Norte');
  });

  it('desativa local depois de confirmar', () => {
    create(WRITE);
    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    element('[data-testid="deactivate-location-9"]').click();
    const request = http.expectOne((r) => r.url === url('desativar-local'));
    expect(request.request.params.get('location_id')).toBe('9');
    request.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();
    flushData([{ ...LOCATION, active: false }]);
    expect(text()).toContain('Local Pedreira Norte desativado.');
  });
});
