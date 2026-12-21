import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { LoginPageComponent } from './login-page.component';
import { AuthService } from '../../../core/auth/auth.service';

describe('LoginPageComponent', () => {
  let fixture: ComponentFixture<LoginPageComponent>;
  let component: LoginPageComponent;
  let router: Router;

  const auth = {
    login: jasmine.createSpy('login'),
    me: jasmine.createSpy('me'),
    takeReturnUrl: jasmine.createSpy('takeReturnUrl'),
  };

  function failWith(status: number, headers?: HttpHeaders): Observable<never> {
    return throwError(() => new HttpErrorResponse({ status, headers }));
  }

  /** Preenche, envia e redesenha a tela. */
  function submit(email = 'ana@local.test', password = 'segredo'): void {
    component.loginForm.setValue({ email, password });
    fixture.nativeElement.querySelector('button[type=submit]').click();
    fixture.detectChanges();
  }

  function alertText(): string {
    return (fixture.nativeElement.querySelector('[role=alert]')?.textContent ?? '').trim();
  }

  beforeEach(async () => {
    auth.login.calls.reset();
    auth.me.calls.reset();
    auth.me.and.returnValue(of({}));
    auth.takeReturnUrl.and.returnValue('/orcamentos/1');

    await TestBed.configureTestingModule({
      imports: [LoginPageComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    spyOn(router, 'navigate').and.resolveTo(true);

    fixture = TestBed.createComponent(LoginPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('não envia o formulário inválido', () => {
    submit('nao-e-email', '');

    expect(auth.login).not.toHaveBeenCalled();
  });

  it('autenticado: carrega o usuário e volta para a página guardada', () => {
    auth.login.and.returnValue(of({ status: 'AUTHENTICATED' }));

    submit();

    expect(auth.login).toHaveBeenCalledWith({ email: 'ana@local.test', password: 'segredo' });
    expect(auth.me).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/orcamentos/1');
  });

  it('com segundo fator, vai para a tela do código', () => {
    auth.login.and.returnValue(of({ status: 'TWO_FACTOR_REQUIRED' }));

    submit();

    expect(router.navigate).toHaveBeenCalledWith(['/2fa']);
    expect(auth.me).not.toHaveBeenCalled();
  });

  it('mostra senha inválida (401) na tela', () => {
    auth.login.and.returnValue(failWith(401));

    submit();

    expect(alertText()).toBe('E-mail ou senha inválidos.');
    expect(component.loading).toBeFalse();
  });

  it('mostra quantos minutos esperar depois de muitas tentativas (429)', () => {
    auth.login.and.returnValue(
      failWith(429, new HttpHeaders({ 'Retry-After': '120' })),
    );

    submit();

    expect(alertText()).toContain('2 minutos');
  });

  it('mostra a falha de conexão', () => {
    auth.login.and.returnValue(failWith(0));

    submit();

    expect(alertText()).toBe('Não foi possível conectar ao servidor.');
  });

  it('mostra o estado de usuário inativo devolvido pelo gateway', () => {
    auth.login.and.returnValue(of({ status: 'INACTIVE_USER' }));

    submit();

    expect(alertText()).toBe('Este usuário está inativo.');
  });

  it('avisa quando o login passa mas os dados do usuário não vêm', () => {
    auth.login.and.returnValue(of({ status: 'AUTHENTICATED' }));
    auth.me.and.returnValue(failWith(500));

    submit();

    expect(alertText()).toContain('não foi possível carregar os dados do usuário');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
