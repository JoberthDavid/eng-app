import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';

import { provideRouter } from '@angular/router';

import {
  provideHttpClient,
  withInterceptors,
  withXhr,
} from '@angular/common/http';

import { routes } from './app.routes';

import { authInterceptor } from './core/auth/auth.interceptor';
import { perfInterceptor } from './core/perf/perf.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({
      eventCoalescing: true,
    }),

    provideRouter(routes),

    /*
     * Registramos o interceptor de autenticação.
     *
     * A partir daqui, qualquer requisição que tenha
     * uma sessão ativa receberá automaticamente:
     *
     * Authorization: Bearer <token>
     */
    // perfInterceptor: medição de desempenho (só age com PERF_ENABLED no manifold).
    provideHttpClient(withXhr(), withInterceptors([perfInterceptor, authInterceptor])),
  ],
};
