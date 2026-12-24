import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { TeamsPageComponent } from './teams-page.component';
import { manifoldUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { Team } from '../../services/team.service';

const TEAM: Team = {
  id: 3,
  name: 'Obras DF',
  is_admin: true,
  members: [
    { user_id: 7, email: 'ana@example.com', name: 'Ana', is_admin: true },
    { user_id: 8, email: 'bia@example.com', name: '', is_admin: false },
  ],
};

describe('TeamsPageComponent', () => {
  let fixture: ComponentFixture<TeamsPageComponent>;
  let component: TeamsPageComponent;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TeamsPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    TestBed.inject(AuthService).user.set({
      id: '7',
      email: 'ana@example.com',
      is_active: true,
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TeamsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne(manifoldUrl('/api/auth/teams/')).flush([TEAM]);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('lista as equipes com os membros', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Obras DF');
    expect(text).toContain('bia@example.com');
    expect(fixture.nativeElement.querySelector('button[aria-label="Retirar da equipe"] app-icon')).not.toBeNull();
    expect(text).toContain('Sair');
  });

  it('cria equipe com os e-mails informados e atualiza o /me', () => {
    component.newName = 'Revisão';
    component.newMembers = 'caio@example.com, dani@example.com';
    component.create();

    const request = http.expectOne(manifoldUrl('/api/auth/teams/'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Revisão',
      member_emails: ['caio@example.com', 'dani@example.com'],
    });
    request.flush({ ...TEAM, id: 4, name: 'Revisão' });
    http
      .expectOne(manifoldUrl('/api/auth/me/'))
      .flush({ id: '7', email: 'ana@example.com', is_active: true });

    expect(component.list.map((team) => team.name)).toEqual([
      'Obras DF',
      'Revisão',
    ]);
    expect(component.notice).toContain('Revisão');
  });

  it('inclui membro e mostra a recusa do manifold', () => {
    component.memberDraft[3] = 'fora@example.com';
    component.addMember(TEAM);
    http
      .expectOne(manifoldUrl('/api/auth/teams/3/members/'))
      .flush(
        {
          email: [
            'Sem conta ativa com esse e-mail. Peça o convite ao administrador.',
          ],
        },
        { status: 400, statusText: 'Bad Request' },
      );
    expect(component.error).toContain('Sem conta ativa');
  });
});
