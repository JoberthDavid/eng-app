import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
} from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { of } from 'rxjs';

import {
  OccurrenceLocationFormComponent,
  coordinate,
} from './occurrence-location-form.component';
import { MaterialService } from '../../../../../services/material.service';
import { integrationUrl } from '../../../../../core/api/api-url';
import {
  OccurrenceSupplier,
  SupplierLocation,
} from '../../../../../models/occurrence.models';

const CREATE_URL = integrationUrl('budget-engine', 'criar-local');
const UPDATE_URL = integrationUrl('budget-engine', 'atualizar-local');

const SUPPLIERS: OccurrenceSupplier[] = [
  {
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
  },
  {
    id: 2,
    legal_name: 'Areal Fechado',
    trade_name: null,
    cnpj: null,
    phone: null,
    email: null,
    legal_representative: null,
    representative_email: null,
    representative_phone: null,
    active: false,
    created_at: '',
    updated_at: '',
  },
];

const LOCATION: SupplierLocation = {
  id: 9,
  supplier: 1,
  name: 'Pedreira Norte',
  street: 'BR-020',
  number: 'km 12',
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
  materials: [
    { id: 4, code: 'M0028', description: 'Brita 1', unit: 'm³', active: true },
    { id: 5, code: 'M0029', description: 'Brita 2', unit: 'm³', active: false },
  ],
  natures: [{ id: 1, code: 'pedreira', name: 'Pedreira' }],
  created_at: '',
  updated_at: '',
};

describe('OccurrenceLocationFormComponent', () => {
  let fixture: ComponentFixture<OccurrenceLocationFormComponent>;
  let component: OccurrenceLocationFormComponent;
  let http: HttpTestingController;
  let search: jasmine.Spy;

  const element = (selector: string): HTMLInputElement =>
    fixture.nativeElement.querySelector(selector);

  const type = (selector: string, value: string): void => {
    const input = element(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  };

  function create(location: SupplierLocation | null): void {
    search = jasmine.createSpy('search').and.returnValue(
      of({
        total: 3,
        items: [
          { code: 'M0082', description: 'Areia média', unit: 'm³' },
          { code: 'M0082', description: 'Areia média', unit: 'm³' },
          { code: 'M0028', description: 'Brita 1', unit: 'm³' },
        ],
      }),
    );
    TestBed.configureTestingModule({
      imports: [OccurrenceLocationFormComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: MaterialService, useValue: { search } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OccurrenceLocationFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('location', location);
    fixture.componentRef.setInput('suppliers', SUPPLIERS);
    fixture.componentRef.setInput('natures', [
      { id: 1, code: 'pedreira', name: 'Pedreira' },
      { id: 2, code: 'areal', name: 'Areal' },
    ]);
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('lê coordenadas com vírgula ou ponto', () => {
    create(null);
    expect(coordinate('-15,65')).toBe(-15.65);
    expect(coordinate(' -47.79 ')).toBe(-47.79);
    expect(coordinate('')).toBeNull();
    expect(Number.isNaN(coordinate('abc') as number)).toBeTrue();
  });

  it('cadastra local com ponto do mapa, natureza e material do SICRO', fakeAsync(() => {
    create(null);
    const options = [...fixture.nativeElement.querySelectorAll('#location-supplier option')]
      .map((option: HTMLOptionElement) => option.textContent?.trim());
    // Fornecedor inativo não aparece para local novo.
    expect(options).toEqual(['Escolha o fornecedor', 'Pedreira Norte']);

    const select = element('#location-supplier') as unknown as HTMLSelectElement;
    select.value = select.options[1].value;
    select.dispatchEvent(new Event('change'));
    type('#location-name', 'Areal do Rio');
    type('#location-municipality', 'Planaltina');
    const state = element('#location-state') as unknown as HTMLSelectElement;
    state.value = 'DF';
    state.dispatchEvent(new Event('change'));

    // Clique no mapa: o pai passa o ponto e o formulário preenche.
    fixture.componentRef.setInput('point', { latitude: -15.6, longitude: -47.7 });
    fixture.detectChanges();
    expect(element('#location-latitude').value).toBe('-15.6');

    (fixture.nativeElement.querySelectorAll('.nature-option input')[1] as HTMLInputElement).click();

    type('#location-material-search', 'areia');
    tick(300);
    fixture.detectChanges();
    expect(search).toHaveBeenCalledWith(
      { searchTerm: 'areia', uf: '', referenceDate: '' }, 0, 30,
    );
    const suggestions = fixture.nativeElement.querySelectorAll('.material-suggestions button');
    expect(suggestions.length).toBe(2);
    (suggestions[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.chips').textContent).toContain('M0082');

    const saved = jasmine.createSpy('saved');
    component.saved.subscribe(saved);
    (fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement).click();

    const request = http.expectOne(CREATE_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(
      jasmine.objectContaining({
        supplier: 1,
        name: 'Areal do Rio',
        municipality: 'Planaltina',
        state: 'DF',
        latitude: '-15.600000',
        longitude: '-47.700000',
        nature_ids: [2],
        material_codes: ['M0082'],
      }),
    );
    request.flush({ ...LOCATION, id: 10, name: 'Areal do Rio' });
    expect(saved).toHaveBeenCalledWith(jasmine.objectContaining({ id: 10 }));
  }));

  it('edita local existente e mostra o erro do backend', () => {
    create(LOCATION);
    expect(element('#location-name').value).toBe('Pedreira Norte');
    expect(element('#location-latitude').value).toBe('-15.65');
    // Só o material ativo vem marcado.
    expect(component.chosenMaterials.map((material) => material.code)).toEqual(['M0028']);
    expect(component.selectedNatures.has(1)).toBeTrue();

    type('#location-latitude', '');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('latitude e longitude juntas');
    (fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    http.expectNone(UPDATE_URL);

    type('#location-longitude', '');
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement).click();
    const request = http.expectOne(UPDATE_URL);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(
      jasmine.objectContaining({
        location_id: 9,
        latitude: null,
        longitude: null,
        material_codes: ['M0028'],
      }),
    );
    request.flush(
      { code: 'VALIDATION_ERROR', message: 'Dados inválidos.', details: { material_codes: ['Material M9999 não encontrado no SICRO.'] } },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.form-error').textContent).toBeTruthy();
    expect(component.saving).toBeFalse();
  });
});
