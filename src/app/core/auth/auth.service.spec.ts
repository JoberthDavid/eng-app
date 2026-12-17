import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from './auth.service';
import { manifoldUrl } from '../api/api-url';

describe('AuthService: permissões', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sem /me, nada é liberado', () => {
    expect(service.can('budget-engine/listar-projetos')).toBeFalse();
  });

  it('o /me preenche o usuário: menus e tela inicial', () => {
    service.me().subscribe();
    http.expectOne(manifoldUrl('/api/auth/me/')).flush({
      id: '2',
      email: 'cot@example.com',
      is_active: true,
      is_superuser: false,
      permissions: ['budget-engine/listar-cotacoes'],
    });
    expect(service.user()?.email).toBe('cot@example.com');
    expect(service.can('budget-engine/listar-cotacoes')).toBeTrue();
    expect(service.can('budget-engine/listar-projetos')).toBeFalse();
    expect(service.homePath()).toBe('/cotacao-materiais');
  });

  it('superusuário pode tudo e começa nos projetos', () => {
    service.me().subscribe();
    http.expectOne(manifoldUrl('/api/auth/me/')).flush({
      id: '1',
      email: 'adm@example.com',
      is_active: true,
      is_superuser: true,
      permissions: [],
    });
    expect(service.can('budget-engine/qualquer-coisa')).toBeTrue();
    expect(service.homePath()).toBe('/projetos');
  });

  it('allows: sem /me não esconde botões; com /me vale o grupo', () => {
    expect(service.allows('budget-engine/vincular-bdi-orcamento')).toBeTrue();

    service.me().subscribe();
    http.expectOne(manifoldUrl('/api/auth/me/')).flush({
      id: '3',
      email: 'rev@example.com',
      is_active: true,
      is_superuser: false,
      permissions: ['budget-engine/consultar-orcamento'],
    });

    expect(service.allows('budget-engine/vincular-bdi-orcamento')).toBeFalse();
    expect(service.allows('budget-engine/consultar-orcamento')).toBeTrue();
  });

  it('ensureUser faz um só /me e devolve null se ele falhar', () => {
    let first: unknown;
    let second: unknown;
    service.ensureUser().subscribe((user) => (first = user));
    service.ensureUser().subscribe((user) => (second = user));
    http
      .expectOne(manifoldUrl('/api/auth/me/'))
      .flush('erro', { status: 500, statusText: 'Erro' });

    expect(first).toBeNull();
    expect(second).toBeNull();
  });

  it('volta à página guardada depois do login, uma vez só', () => {
    sessionStorage.removeItem('eng_app_return_url');
    service.rememberReturnUrl('/orcamentos/1/transportes');
    service.rememberReturnUrl('//outro-site.com');

    expect(service.takeReturnUrl()).toBe('/orcamentos/1/transportes');
    expect(service.takeReturnUrl()).toBe('/projetos');
  });
});
