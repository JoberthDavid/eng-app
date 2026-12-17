import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { NotFoundPageComponent } from './not-found-page.component';


describe('NotFoundPageComponent', () => {
  it('mostra o endereço pedido e o link para a tela inicial', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '**', component: NotFoundPageComponent }])]
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/rota/inexistente');

    const element = harness.routeNativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toContain('Página não encontrada');
    expect(element.querySelector('code')?.textContent).toBe('/rota/inexistente');
    expect(element.querySelector('a')?.getAttribute('href')).toBe('/');
    expect(TestBed.inject(Router).url).toBe('/rota/inexistente');
  });
});
