import { TestBed } from '@angular/core/testing';

import { provideHttpClient, withXhr } from '@angular/common/http';

import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import {
  OccurrenceLocationFilters,
  OccurrenceSupplier,
  SupplierLocation,
} from '../models/occurrence.models';

import { OccurrenceService } from './occurrence.service';

import { MANIFOLD_API_URL } from '../core/api/api-url';

describe('OccurrenceService', () => {
  let service: OccurrenceService;
  let httpMock: HttpTestingController;

  const apiUrl = `${MANIFOLD_API_URL}/api/integrations/budget-engine`;

  const mockLocation: SupplierLocation = {
    id: 1,
    supplier: 1,
    name: 'Pedreira Teste',
    street: 'Rodovia GO-020',
    number: null,
    complement: null,
    neighborhood: null,
    municipality: 'Goiânia',
    state: 'GO',
    postal_code: null,
    latitude: -16.6201,
    longitude: -49.2504,
    source: 'MANUAL',
    external_reference: null,
    active: true,
    materials: [
      {
        id: 1,
        code: 'BRITA-01',
        description: 'Brita 1',
        unit: 'm³',
        active: true,
      },
    ],
    natures: [
      {
        id: 1,
        code: 'PED',
        name: 'Pedreira',
      },
    ],
    created_at: '2026-11-13T10:00:00Z',
    updated_at: '2026-11-13T10:00:00Z',
  };

  const mockSupplier: OccurrenceSupplier = {
    id: 1,
    legal_name: 'Fornecedor Teste LTDA',
    trade_name: 'Fornecedor Teste',
    cnpj: '00000000000100',
    phone: null,
    email: 'teste@example.com',
    legal_representative: null,
    representative_email: null,
    representative_phone: null,
    active: true,
    created_at: '2026-11-13T10:00:00Z',
    updated_at: '2026-11-13T10:00:00Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        OccurrenceService,
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
      ],
    });

    service = TestBed.inject(OccurrenceService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('deve ser criado', () => {
    expect(service).toBeTruthy();
  });

  it('deve consultar locais sem filtros', () => {
    service.getLocations().subscribe((response) => {
      expect(response.length).toBe(1);
      expect(response[0].name).toBe('Pedreira Teste');
    });

    const req = httpMock.expectOne(`${apiUrl}/listar-locais/`);

    expect(req.request.method).toBe('GET');

    req.flush([mockLocation]);
  });

  it('deve consultar locais com todos os filtros', () => {
    const filters: OccurrenceLocationFilters = {
      supplier_id: 1,
      state: 'GO',
      municipality: 'Goiânia',
      material_id: 1,
      nature_id: 1,
      material_status: 'active',
    };

    service.getLocations(filters).subscribe((response) => {
      expect(response.length).toBe(1);
      expect(response[0].id).toBe(1);
    });

    const req = httpMock.expectOne(
      (request) => request.url === `${apiUrl}/listar-locais/`,
    );

    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('supplier_id')).toBe('1');
    expect(req.request.params.get('state')).toBe('GO');
    expect(req.request.params.get('municipality')).toBe('Goiânia');
    expect(req.request.params.get('material_id')).toBe('1');
    expect(req.request.params.get('nature_id')).toBe('1');
    expect(req.request.params.get('material_status')).toBe('active');

    req.flush([mockLocation]);
  });

  it('deve consultar um local pelo identificador', () => {
    service.getLocation(1).subscribe((response) => {
      expect(response.id).toBe(1);
      expect(response.name).toBe('Pedreira Teste');
    });

    const req = httpMock.expectOne(`${apiUrl}/consultar-local/?location_id=1`);

    expect(req.request.method).toBe('GET');

    req.flush(mockLocation);
  });

  it('deve consultar a lista de fornecedores', () => {
    service.getSuppliers().subscribe((response) => {
      expect(response.length).toBe(1);
      expect(response[0].legal_name).toBe('Fornecedor Teste LTDA');
    });

    const req = httpMock.expectOne(`${apiUrl}/listar-fornecedores/`);

    expect(req.request.method).toBe('GET');

    req.flush([mockSupplier]);
  });

  it('lista as naturezas dos locais', () => {
    service.getNatures().subscribe((natures) => {
      expect(natures.map((nature) => nature.code)).toEqual(['pedreira']);
    });

    const req = httpMock.expectOne(`${apiUrl}/listar-naturezas/`);
    expect(req.request.method).toBe('GET');
    req.flush([{ id: 1, code: 'pedreira', name: 'Pedreira' }]);
  });

  it('cria, atualiza e desativa fornecedor', () => {
    service.createSupplier({ legal_name: 'Areal Lemos Ltda' }).subscribe();
    let req = httpMock.expectOne(`${apiUrl}/criar-fornecedor/`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ legal_name: 'Areal Lemos Ltda' });
    req.flush(mockSupplier);

    service.updateSupplier(4, { phone: '61 3333-0000' }).subscribe();
    req = httpMock.expectOne(`${apiUrl}/atualizar-fornecedor/`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ supplier_id: 4, phone: '61 3333-0000' });
    req.flush(mockSupplier);

    service.deactivateSupplier(4).subscribe();
    req = httpMock.expectOne((r) => r.url === `${apiUrl}/desativar-fornecedor/`);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.params.get('supplier_id')).toBe('4');
    req.flush(null);
  });

  it('cria, atualiza e desativa local, com materiais pelo código SICRO', () => {
    const input = {
      supplier: 1,
      name: 'Areal Norte',
      municipality: 'Goiânia',
      state: 'GO',
      latitude: '-16.600000',
      longitude: '-49.200000',
      nature_ids: [2],
      material_codes: ['M0028'],
    };

    service.createLocation(input).subscribe();
    let req = httpMock.expectOne(`${apiUrl}/criar-local/`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(input);
    req.flush(mockLocation);

    service.updateLocation(7, { material_codes: [] }).subscribe();
    req = httpMock.expectOne(`${apiUrl}/atualizar-local/`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ location_id: 7, material_codes: [] });
    req.flush(mockLocation);

    service.deactivateLocation(7).subscribe();
    req = httpMock.expectOne((r) => r.url === `${apiUrl}/desativar-local/`);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.params.get('location_id')).toBe('7');
    req.flush(null);
  });
});
