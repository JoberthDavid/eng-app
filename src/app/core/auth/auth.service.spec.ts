import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { AuthService } from './auth.service';
import { manifoldUrl } from '../api/api-url';

describe('AuthService: permissões', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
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
      id: '2', email: 'cot@example.com', is_active: true, is_superuser: false,
      permissions: ['budget-engine/listar-cotacoes']
    });
    expect(service.user()?.email).toBe('cot@example.com');
    expect(service.can('budget-engine/listar-cotacoes')).toBeTrue();
    expect(service.can('budget-engine/listar-projetos')).toBeFalse();
    expect(service.homePath()).toBe('/cotacao-materiais');
  });

  it('superusuário pode tudo e começa nos projetos', () => {
    service.me().subscribe();
    http.expectOne(manifoldUrl('/api/auth/me/')).flush({
      id: '1', email: 'adm@example.com', is_active: true, is_superuser: true, permissions: []
    });
    expect(service.can('budget-engine/qualquer-coisa')).toBeTrue();
    expect(service.homePath()).toBe('/projetos');
  });
});
