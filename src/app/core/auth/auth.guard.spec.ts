import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Component, ChangeDetectionStrategy } from '@angular/core';
import { of } from 'rxjs';

import { authGuard } from './auth.guard';
import { AuthService, isSafeReturnUrl } from './auth.service';

@Component({
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: 'tela',
})
class PageComponent {}

describe('authGuard', () => {
  function setup(options: { token: boolean; permissions?: string[] | null }) {
    const permissions = options.permissions;
    const auth = {
      isAuthenticated: () => options.token,
      rememberReturnUrl: jasmine.createSpy('rememberReturnUrl'),
      ensureUser: () => of(permissions === null ? null : { permissions }),
      canAny: (...operations: string[]) =>
        operations.some((op) => (permissions ?? []).includes(op)),
      homePath: () =>
        (permissions ?? []).includes('budget-engine/listar-projetos')
          ? '/projetos'
          : (permissions ?? []).includes('budget-engine/listar-cotacoes')
            ? '/cotacao-materiais'
            : '/projetos',
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        provideRouter([
          { path: 'login', component: PageComponent },
          { path: 'equipes', component: PageComponent },
          { path: 'cotacao-materiais', component: PageComponent },
          {
            path: 'projetos',
            component: PageComponent,
            canActivate: [authGuard],
            data: { operation: 'budget-engine/listar-projetos' },
          },
          {
            path: 'ner',
            component: PageComponent,
            canActivate: [authGuard],
            data: {
              operation: [
                'budget-engine/criar-calculo-ner',
                'budget-engine/consultar-ner-orcamento',
              ],
            },
          },
          { path: 'livre', component: PageComponent, canActivate: [authGuard] },
        ]),
      ],
    });

    return auth;
  }

  async function go(url: string): Promise<string> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url;
  }

  it('sem sessão vai para o login e guarda a página', async () => {
    const auth = setup({ token: false });

    expect(await go('/projetos?x=1')).toBe('/login');
    expect(auth.rememberReturnUrl).toHaveBeenCalledWith('/projetos?x=1');
  });

  it('abre a rota quando o grupo tem a operação', async () => {
    setup({ token: true, permissions: ['budget-engine/listar-projetos'] });

    expect(await go('/projetos')).toBe('/projetos');
  });

  it('aceita qualquer uma das operações da lista', async () => {
    setup({
      token: true,
      permissions: ['budget-engine/consultar-ner-orcamento'],
    });

    expect(await go('/ner')).toBe('/ner');
  });

  it('o Cotador que abre /projetos cai nas cotações', async () => {
    setup({ token: true, permissions: ['budget-engine/listar-cotacoes'] });

    expect(await go('/projetos')).toBe('/cotacao-materiais');
  });

  it('sem nenhuma tela inicial permitida vai para Equipes, sem laço', async () => {
    setup({ token: true, permissions: [] });

    expect(await go('/projetos')).toBe('/equipes');
  });

  it('rota sem operação e /me que falhou: abre e deixa o 401 com o interceptor', async () => {
    setup({ token: true, permissions: null });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/livre');
    expect(TestBed.inject(Router).url).toBe('/livre');
    await harness.navigateByUrl('/projetos');
    expect(TestBed.inject(Router).url).toBe('/projetos');
  });
});

describe('isSafeReturnUrl', () => {
  it('aceita só caminhos internos fora das telas de login', () => {
    expect(isSafeReturnUrl('/orcamentos/1/transportes')).toBeTrue();
    expect(isSafeReturnUrl('//outro-site.com')).toBeFalse();
    expect(isSafeReturnUrl('https://outro-site.com')).toBeFalse();
    expect(isSafeReturnUrl('/login')).toBeFalse();
    expect(isSafeReturnUrl('/2fa?x=1')).toBeFalse();
    expect(isSafeReturnUrl('/loginx')).toBeTrue();
  });
});
