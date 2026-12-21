import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';

import {
  ForgotPasswordPageComponent,
  InvitePageComponent,
  ResetPasswordPageComponent,
} from './password-pages';
import { manifoldUrl } from '../../../core/api/api-url';

function configure(query: Record<string, string> = {}): HttpTestingController {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withXhr()),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
      },
    ],
  });
  return TestBed.inject(HttpTestingController);
}

describe('Convite e senha', () => {
  it('convite: mostra o e-mail e cria a senha', () => {
    const http = configure({ token: 'abc' });
    const fixture = TestBed.createComponent(InvitePageComponent);
    fixture.detectChanges();
    const check = http.expectOne(
      (req) =>
        req.url === manifoldUrl('/api/auth/invite/') && req.method === 'GET',
    );
    expect(check.request.params.get('token')).toBe('abc');
    check.flush({
      email: 'nova@example.com',
      first_name: 'Nova',
      last_name: '',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('nova@example.com');

    const component = fixture.componentInstance;
    component.password = 'Senha-forte-2026!';
    component.password2 = 'outra';
    component.submit();
    expect(component.errors).toEqual(['As senhas não conferem.']);

    component.password2 = 'Senha-forte-2026!';
    component.submit();
    const accept = http.expectOne(
      (req) =>
        req.url === manifoldUrl('/api/auth/invite/') && req.method === 'POST',
    );
    expect(accept.request.body).toEqual({
      token: 'abc',
      password: 'Senha-forte-2026!',
      first_name: 'Nova',
      last_name: '',
    });
    accept.flush({ status: 'ACTIVATED' });
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="invite-done"]'),
    ).not.toBeNull();
    http.verify();
  });

  it('convite: mostra as regras de senha recusadas', () => {
    const http = configure({ token: 'abc' });
    const fixture = TestBed.createComponent(InvitePageComponent);
    fixture.detectChanges();
    http
      .expectOne((req) => req.method === 'GET')
      .flush({ email: 'x@example.com', first_name: '', last_name: '' });
    const component = fixture.componentInstance;
    component.password = component.password2 = '123';
    component.submit();
    http
      .expectOne((req) => req.method === 'POST')
      .flush(
        { password: ['Esta senha é muito curta.'] },
        { status: 400, statusText: 'Bad Request' },
      );
    expect(component.errors).toEqual(['Esta senha é muito curta.']);
  });

  it('esqueci a senha: pede o link', () => {
    const http = configure();
    const fixture = TestBed.createComponent(ForgotPasswordPageComponent);
    const component = fixture.componentInstance;
    component.email = ' u@example.com ';
    component.submit();
    const request = http.expectOne(manifoldUrl('/api/auth/password/reset/'));
    expect(request.request.body).toEqual({ email: 'u@example.com' });
    request.flush({
      detail: 'Se o e-mail tiver uma conta ativa, enviamos um link.',
    });
    expect(component.sent).toContain('enviamos');
  });

  it('redefinir: grava a nova senha', () => {
    const http = configure({ token: 'xyz' });
    const fixture = TestBed.createComponent(ResetPasswordPageComponent);
    const component = fixture.componentInstance;
    component.password = component.password2 = 'Outra-senha-2026!';
    component.submit();
    const request = http.expectOne(
      manifoldUrl('/api/auth/password/reset/confirm/'),
    );
    expect(request.request.body).toEqual({
      token: 'xyz',
      password: 'Outra-senha-2026!',
    });
    request.flush({ status: 'PASSWORD_CHANGED' });
    expect(component.done).toBeTrue();
  });
});
