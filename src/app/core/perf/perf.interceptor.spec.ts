import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';

import { manifoldUrl } from '../api/api-url';
import { PerfReporter, perfInterceptor } from './perf.interceptor';

describe('perfInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([perfInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('manda o tempo visto quando o manifold mede (X-Perf-Id)', fakeAsync(() => {
    http.get('/api/x').subscribe();
    controller.expectOne('/api/x').flush({}, { headers: { 'X-Perf-Id': 'abc' } });
    http.get('/api/y').subscribe({ error: () => undefined });
    controller.expectOne('/api/y').flush({}, { status: 404, statusText: 'Not Found', headers: { 'X-Perf-Id': 'def' } });

    tick(PerfReporter.DELAY_MS);

    const send = controller.expectOne(manifoldUrl('/api/perf/client/'));
    const samples = send.request.body.samples as { id: string; client_ms: number }[];
    expect(samples.map((item) => item.id)).toEqual(['abc', 'def']);
    expect(samples.every((item) => item.client_ms >= 0)).toBeTrue();
    expect(send.request.headers.has('Authorization')).toBeFalse();
    send.flush({ updated: 2 });
  }));

  it('não faz nada quando o servidor não mede', fakeAsync(() => {
    http.get('/api/x').subscribe();
    controller.expectOne('/api/x').flush({});
    tick(PerfReporter.DELAY_MS);
    controller.expectNone(manifoldUrl('/api/perf/client/'));
  }));
});
