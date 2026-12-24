/**
 * Medição de desempenho (plug and play).
 *
 * Mede quanto o usuário esperou por cada requisição e manda ao manifold,
 * que junta com o tempo de banco, Python e rede de cada serviço (admin ›
 * Desempenho). Só age quando o manifold mede (PERF_ENABLED=True): a
 * resposta traz o cabeçalho X-Perf-Id. Desligado no servidor, não faz nada.
 *
 * Para remover: tirar perfInterceptor do app.config.ts e apagar esta pasta.
 */
import { HttpBackend, HttpClient, HttpErrorResponse, HttpEventType, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { tap } from 'rxjs';

import { manifoldUrl } from '../api/api-url';

export interface ClientTiming {
  id: string;
  client_ms: number;
}

const CLIENT_PATH = '/api/perf/client/';

@Injectable({ providedIn: 'root' })
export class PerfReporter {
  /** HttpClient sem interceptors: o envio não é medido nem leva token. */
  private readonly http = new HttpClient(inject(HttpBackend));
  private queue: ClientTiming[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  static readonly BATCH = 20;
  static readonly DELAY_MS = 3000;

  add(timing: ClientTiming): void {
    this.queue.push(timing);
    if (this.queue.length >= PerfReporter.BATCH) {
      this.flush();
    } else if (!this.timer) {
      this.timer = setTimeout(() => this.flush(), PerfReporter.DELAY_MS);
    }
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const samples = this.queue.splice(0);
    if (samples.length === 0) {
      return;
    }
    this.http.post(manifoldUrl(CLIENT_PATH), { samples }).subscribe({ error: () => undefined });
  }
}

export const perfInterceptor: HttpInterceptorFn = (request, next) => {
  if (request.url.includes(CLIENT_PATH)) {
    return next(request);
  }

  const reporter = inject(PerfReporter);
  const started = performance.now();

  const report = (id: string | null) => {
    if (id) {
      reporter.add({ id, client_ms: Math.round((performance.now() - started) * 10) / 10 });
    }
  };

  return next(request).pipe(
    tap({
      next: (event) => {
        if (event.type === HttpEventType.Response) {
          report(event.headers.get('X-Perf-Id'));
        }
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse) {
          report(error.headers?.get('X-Perf-Id') ?? null);
        }
      },
    }),
  );
};
