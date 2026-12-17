import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
} from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { MaterialsPageComponent } from './materials-page.component';
import { integrationUrl } from '../../../core/api/api-url';

const FILES_URL = integrationUrl('pricebook-engine', 'listar-arquivos-base');
const VALUES_URL = integrationUrl(
  'pricebook-engine',
  'buscar-valores-monetarios',
);

const FILES = {
  count: 3,
  results: [
    { uf: 'GO', data_base: '2023-07-01' },
    { uf: 'DF', data_base: '2023-10-01' },
    { uf: 'DF', data_base: '2023-07-01' },
  ],
};

const value = (id: number, code: string, description: string) => ({
  id,
  generic_item: code,
  description,
  monetary_value: '1.2500',
  unit: 'kg',
  group: 'MA',
  classification: 'CU',
  type_system: 'NA',
  source_file: { id: 1, uf: 'DF', data_base: '2023-10-01' },
});

describe('MaterialsPageComponent', () => {
  let component: MaterialsPageComponent;
  let fixture: ComponentFixture<MaterialsPageComponent>;
  let http: HttpTestingController;

  const expectValues = (): TestRequest =>
    http.expectOne((req) => req.url === VALUES_URL);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MaterialsPageComponent],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    });

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MaterialsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('carrega UFs e datas-base e busca a data-base mais recente', () => {
    const files = http.expectOne((req) => req.url === FILES_URL);
    expect(files.request.params.get('type_file')).toBe('MA');
    files.flush(FILES);

    expect(component.ufOptions).toEqual(['DF', 'GO']);
    expect(component.referenceDateOptions).toEqual([
      '2023-10-01',
      '2023-07-01',
    ]);

    const request = expectValues();
    expect(request.request.params.get('group')).toBe('MA');
    expect(request.request.params.get('source_file')).toBe('2023-10-01');
    expect(request.request.params.has('search')).toBeFalse();
    request.flush({
      count: 1,
      results: [value(7, 'M0001', 'Cimento Portland')],
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('M0001');
    expect(text).toContain('Cimento Portland');
    expect(text).toContain('10/2023');
    expect(text).toContain('R$');
    expect(text).toContain('1,25');
  });

  it('busca pelo termo digitado, com pausa, e filtra por UF', fakeAsync(() => {
    http.expectOne((req) => req.url === FILES_URL).flush(FILES);
    expectValues().flush({ count: 0, results: [] });

    component.searchTerm.setValue('cim');
    tick(299);
    http.expectNone((req) => req.url === VALUES_URL);
    tick(1);

    const search = expectValues();
    expect(search.request.params.get('search')).toBe('cim');
    search.flush({
      count: 1,
      results: [value(7, 'M0001', 'Cimento Portland')],
    });

    component.uf.setValue('DF');
    const byUf = expectValues();
    expect(byUf.request.params.get('source_file_uf')).toBe('DF');
    expect(byUf.request.params.get('search')).toBe('cim');
    byUf.flush({ count: 1, results: [value(7, 'M0001', 'Cimento Portland')] });

    expect(component.materials.length).toBe(1);
  }));

  it('pagina os resultados', () => {
    http.expectOne((req) => req.url === FILES_URL).flush(FILES);
    expectValues().flush({
      count: 120,
      results: [value(1, 'M0001', 'A')],
    });
    fixture.detectChanges();

    expect(component.hasNext).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('1–50 de 120');

    component.nextPage();
    const next = expectValues();
    expect(next.request.params.get('offset')).toBe('50');
    next.flush({ count: 120, results: [value(2, 'M0002', 'B')] });

    expect(component.offset).toBe(50);
    expect(component.hasPrevious).toBeTrue();
  });

  it('mostra o erro do gateway', () => {
    http.expectOne((req) => req.url === FILES_URL).flush(FILES);
    expectValues().flush(
      { detail: 'A integração retornou HTTP 500: erro' },
      { status: 502, statusText: 'Bad Gateway' },
    );
    fixture.detectChanges();

    expect(component.error).toContain('HTTP 500');
    expect(
      fixture.nativeElement.querySelector('[role="alert"]'),
    ).not.toBeNull();
  });

  it('busca sem filtros quando os arquivos-base não carregam', () => {
    http
      .expectOne((req) => req.url === FILES_URL)
      .flush({}, { status: 502, statusText: 'Bad Gateway' });

    const request = expectValues();
    expect(request.request.params.has('source_file')).toBeFalse();
    request.flush({ count: 0, results: [] });
  });
});
