import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { OwnItemsPageComponent } from './own-items-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { ApiOwnItem } from '../../core/integrations/budget/budget-api.models';

const url = (operation: string) => integrationUrl('budget-engine', operation);

function item(overrides: Partial<ApiOwnItem> = {}): ApiOwnItem {
  return {
    id: 1,
    kind: 'MA',
    kind_label: 'Material',
    code: 'PM-0001',
    description: 'Brita reciclada',
    unit: 'm³',
    unit_mass: '1.650000',
    active: true,
    team_id: null,
    owner_user_id: 7,
    in_use: false,
    updated_at: '2026-12-18T10:00:00Z',
    ...overrides,
  };
}

const ROLLER = item({ id: 2, kind: 'EQ', kind_label: 'Equipamento', code: 'PE-0001', description: 'Rolo', unit: 'h', unit_mass: null, team_id: 4, in_use: true });
const OLD = item({ id: 3, code: 'PM-0002', description: 'Antigo', active: false });

describe('OwnItemsPageComponent', () => {
  let fixture: ComponentFixture<OwnItemsPageComponent>;
  let component: OwnItemsPageComponent;
  let http: HttpTestingController;

  const editor = ['budget-engine/listar-itens-proprios', 'budget-engine/criar-item-proprio'];
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const query = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement | null;

  function setUp(permissions: string[], results = [item(), ROLLER, OLD]): void {
    TestBed.configureTestingModule({
      imports: [OwnItemsPageComponent],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(AuthService).user.set({
      id: '7', email: 'u@example.com', is_active: true, permissions,
      teams: [{ id: 4, name: 'Obras', is_admin: false }],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OwnItemsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne((req) => req.url === url('listar-itens-proprios')).flush({ results });
    if (permissions.includes('budget-engine/criar-item-proprio')) {
      const next = http.expectOne((req) => req.url === url('sugerir-codigo-item-proprio'));
      expect(next.request.params.get('kind')).toBe('MA');
      expect(next.request.params.has('team_id')).toBeFalse();
      next.flush({ kind: 'MA', code: 'PM-0003' });
    }
    fixture.detectChanges();
  }

  afterEach(() => http?.verify());

  it('UC-19 passo 2: composição própria com link para a estrutura, também para quem só lê', () => {
    const calcada = item({ id: 9, kind: 'CO', kind_label: 'Composição', code: 'PC-0001', description: 'Calçada', unit: 'm²', unit_mass: null });
    setUp(['budget-engine/listar-itens-proprios'], [item(), calcada]);
    component.kindFilter.set('CO');
    fixture.detectChanges();
    expect(component.counts()['CO']).toBe(1);
    const link = query('[data-testid="own-structure-PC-0001"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/itens-proprios/9/estrutura');
    expect(query('[data-testid="own-structure-PM-0001"]')).toBeNull();
  });

  it('lista os ativos com tipo, domínio e massa; inativos só a pedido', () => {
    setUp(editor);
    const brita = query('[data-testid="own-item-PM-0001"]')!;
    expect(brita.textContent).toContain('Brita reciclada');
    expect(brita.textContent).toContain('1,65');
    expect(brita.textContent).toContain('Pessoal');
    expect(query('[data-testid="own-item-PE-0001"]')!.textContent).toContain('Equipe Obras');
    expect(query('[data-testid="own-item-PM-0002"]')).toBeNull();
    component.showInactive.set(true);
    fixture.detectChanges();
    expect(query('[data-testid="own-item-PM-0002"]')!.textContent).toContain('Inativo');
    // Em uso: sem excluir.
    expect(query('[data-testid="own-remove-PE-0001"]')).toBeNull();
    expect(query('[data-testid="own-remove-PM-0001"]')).not.toBeNull();
  });

  it('filtra por tipo e pesquisa', () => {
    setUp(editor);
    component.kindFilter.set('EQ');
    fixture.detectChanges();
    expect(component.visible().map((row) => row.code)).toEqual(['PE-0001']);
    component.kindFilter.set('');
    component.search.set('brita');
    expect(component.visible().map((row) => row.code)).toEqual(['PM-0001']);
  });

  it('cadastra com o código sugerido e a equipe escolhida', () => {
    setUp(editor);
    expect(component.code).toBe('PM-0003');
    component.changeDomain('4');
    http.expectOne((req) => req.url === url('sugerir-codigo-item-proprio') && req.params.get('team_id') === '4')
      .flush({ kind: 'MA', code: 'PM-0001' });
    expect(component.code).toBe('PM-0001');
    component.description = 'Areia de britagem';
    component.unit = 'm³';
    component.unitMass = '1,5';
    component.add();
    const request = http.expectOne(url('criar-item-proprio'));
    expect(request.request.body).toEqual({
      kind: 'MA', code: 'PM-0001', description: 'Areia de britagem', unit: 'm³', unit_mass: '1.5', team_id: 4,
    });
    request.flush(item({ id: 9, description: 'Areia de britagem', team_id: 4 }));
    http.expectOne((req) => req.url === url('sugerir-codigo-item-proprio')).flush({ kind: 'MA', code: 'PM-0002' });
    fixture.detectChanges();
    expect(text()).toContain('cadastrado');
    expect(component.code).toBe('PM-0002');
  });

  it('equipamento troca a unidade para h e não manda massa', () => {
    setUp(editor);
    component.changeKind('EQ');
    http.expectOne((req) => req.url === url('sugerir-codigo-item-proprio') && req.params.get('kind') === 'EQ')
      .flush({ kind: 'EQ', code: 'PE-0002' });
    expect(component.unit).toBe('h');
    expect(component.code).toBe('PE-0002');
    component.description = 'Caminhão pipa';
    component.add();
    const request = http.expectOne(url('criar-item-proprio'));
    expect(request.request.body.unit_mass).toBeNull();
    expect(request.request.body.kind).toBe('EQ');
    request.flush(item({ id: 10, kind: 'EQ', code: 'PE-0002' }));
    http.expectOne((req) => req.url === url('sugerir-codigo-item-proprio')).flush({ kind: 'EQ', code: 'PE-0003' });
  });

  it('altera sem mudar o código de item em uso, inativa e mostra o erro da API', () => {
    setUp(editor);
    component.edit(ROLLER);
    component.draft.description = 'Rolo pé de carneiro';
    component.save(ROLLER);
    const request = http.expectOne((req) => req.url === url('atualizar-item-proprio'));
    expect(request.request.params.get('own_item_id')).toBe('2');
    expect(request.request.body).toEqual({ description: 'Rolo pé de carneiro', unit: 'h' });
    request.flush({ ...ROLLER, description: 'Rolo pé de carneiro' });
    component.toggleActive(item());
    http.expectOne((req) => req.url === url('atualizar-item-proprio')).flush(
      { code: ['O código segue o padrão do SICRO.'] }, { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();
    expect(query('[data-testid="own-items-error"]')).not.toBeNull();
  });

  it('exclui depois de confirmar', fakeAsync(() => {
    setUp(editor);
    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    component.remove(item());
    tick();
    http.expectOne((req) => req.url === url('excluir-item-proprio')).flush(null);
    http.expectOne((req) => req.url === url('sugerir-codigo-item-proprio')).flush({ kind: 'MA', code: 'PM-0001' });
    expect(component.items().map((row) => row.code)).toEqual(['PE-0001', 'PM-0002']);
  }));

  it('o Revisor só consulta', () => {
    setUp(['budget-engine/listar-itens-proprios']);
    expect(query('[data-testid="own-add"]')).toBeNull();
    expect(query('[data-testid="own-edit-PM-0001"]')).toBeNull();
  });
});
