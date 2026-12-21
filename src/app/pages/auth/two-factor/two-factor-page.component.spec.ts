import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { TwoFactorPageComponent } from './two-factor-page.component';
import { AuthService } from '../../../core/auth/auth.service';

describe('TwoFactorPageComponent', () => {
  let fixture: ComponentFixture<TwoFactorPageComponent>;
  let component: TwoFactorPageComponent;
  let router: Router;

  const PENDING = { challenge_id: 'ch-1', attempts_remaining: 5 };

  const auth = {
    getPendingTwoFactor: jasmine.createSpy('getPendingTwoFactor'),
    verifyTwoFactor: jasmine.createSpy('verifyTwoFactor'),
    me: jasmine.createSpy('me'),
    takeReturnUrl: jasmine.createSpy('takeReturnUrl'),
    clearSession: jasmine.createSpy('clearSession'),
  };

  async function create(pending: typeof PENDING | null = PENDING): Promise<void> {
    auth.getPendingTwoFactor.and.returnValue(pending);

    await TestBed.configureTestingModule({
      imports: [TwoFactorPageComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    spyOn(router, 'navigate').and.resolveTo(true);

    fixture = TestBed.createComponent(TwoFactorPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function submit(code = '123456'): void {
    component.twoFactorForm.setValue({ code });
    fixture.nativeElement.querySelector('button[type=submit]').click();
    fixture.detectChanges();
  }

  function alertText(): string {
    return (fixture.nativeElement.querySelector('[role=alert]')?.textContent ?? '').trim();
  }

  beforeEach(() => {
    Object.values(auth).forEach((spy) => spy.calls.reset());
    auth.me.and.returnValue(of({}));
    auth.takeReturnUrl.and.returnValue('/projetos');
  });

  it('sem desafio pendente, volta para o login', async () => {
    await create(null);

    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('só aceita código de 6 dígitos', async () => {
    await create();

    submit('12ab');

    expect(auth.verifyTwoFactor).not.toHaveBeenCalled();
  });

  it('código certo: envia o desafio, carrega o usuário e segue', async () => {
    await create();
    auth.verifyTwoFactor.and.returnValue(of({ status: 'AUTHENTICATED' }));

    submit('654321');

    expect(auth.verifyTwoFactor).toHaveBeenCalledWith({ challenge_id: 'ch-1', code: '654321' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/projetos');
  });

  it('código errado: mostra as tentativas restantes', async () => {
    await create();
    auth.verifyTwoFactor.and.returnValue(
      of({ status: 'TWO_FACTOR_INVALID_CODE', attempts_remaining: 1 }),
    );

    submit();

    expect(alertText()).toBe('Código inválido. Resta 1 tentativa.');
  });

  it('código expirado pede novo login', async () => {
    await create();
    auth.verifyTwoFactor.and.returnValue(of({ status: 'TWO_FACTOR_EXPIRED' }));

    submit();

    expect(alertText()).toBe('O código expirou. Faça o login novamente.');
  });

  it('muitas tentativas (429): mostra quanto esperar', async () => {
    await create();
    auth.verifyTwoFactor.and.returnValue(
      throwError(
        () => new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': '60' }) }),
      ),
    );

    submit();

    expect(alertText()).toContain('um minuto');
    expect(component.loading).toBeFalse();
  });

  it('desafio que sumiu entre a abertura e o envio', async () => {
    await create();
    auth.getPendingTwoFactor.and.returnValue(null);

    submit();

    expect(auth.verifyTwoFactor).not.toHaveBeenCalled();
    expect(alertText()).toContain('expirou');
  });

  it('voltar ao login limpa a sessão', async () => {
    await create();

    component.backToLogin();

    expect(auth.clearSession).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });
});
