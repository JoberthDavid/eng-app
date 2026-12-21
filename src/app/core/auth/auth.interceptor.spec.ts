import { TestBed } from '@angular/core/testing';
import {
  HttpClient,
  provideHttpClient,
  withInterceptors,
  withXhr,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Router } from '@angular/router';

import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import { integrationUrl } from '../api/api-url';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withXhr(), withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            getToken: () => 'token-do-usuario',
            clearSession: jasmine.createSpy('clearSession'),
            rememberReturnUrl: jasmine.createSpy('rememberReturnUrl'),
          },
        },
        {
          provide: Router,
          useValue: {
            navigate: jasmine.createSpy('navigate'),
            url: '/orcamentos/1',
          },
        },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('envia o token para o gateway', () => {
    const url = integrationUrl('budget-engine', 'listar-bdis');

    http.get(url).subscribe();

    const request = httpMock.expectOne(url);

    expect(request.request.headers.get('Authorization')).toBe(
      'Bearer token-do-usuario',
    );

    request.flush([]);
  });

  it('não envia o token para outro host', () => {
    const url = 'https://tile.openstreetmap.org/1/1/1.png';

    http.get(url).subscribe();

    const request = httpMock.expectOne(url);

    expect(request.request.headers.has('Authorization')).toBeFalse();

    request.flush('');
  });
});
