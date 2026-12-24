import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { ProjectsPageComponent } from './projects-page.component';
import { integrationUrl } from '../../../core/api/api-url';
import { apiProjectFixture } from '../../../core/integrations/budget/budget-api.fixtures';

describe('ProjectsPageComponent', () => {
  let component: ProjectsPageComponent;
  let fixture: ComponentFixture<ProjectsPageComponent>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectsPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectsPageComponent);
    component = fixture.componentInstance;

    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('lista os projetos do budget-engine', () => {
    http
      .expectOne(integrationUrl('budget-engine', 'listar-projetos'))
      .flush([apiProjectFixture()]);

    fixture.detectChanges();

    expect(component.projects().length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('PRJ-001');
  });

  it('liga a equipe à tela de equipe do projeto e não tem coluna Ação', () => {
    http
      .expectOne(integrationUrl('budget-engine', 'listar-projetos'))
      .flush([
        { ...apiProjectFixture(), id: 1, team_id: 4 },
        { ...apiProjectFixture(), id: 2, code: 'PRJ-002', team_id: null },
      ]);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const link = element.querySelector('[data-testid="project-team-link-1"]');
    expect(link?.getAttribute('href')).toBe('/projetos/1/equipe');
    expect(link?.textContent?.trim()).toBe('Equipe 4');
    expect(element.querySelector('[data-testid="project-team-link-2"]')).toBeNull();
    expect(element.textContent).not.toContain('Ação');
  });

  it('mostra o erro devolvido pela API ao criar projeto duplicado', () => {
    http
      .expectOne(integrationUrl('budget-engine', 'listar-projetos'))
      .flush([]);

    component.openCreateProject();
    component.projectForm.setValue({ code: 'PRJ-001', description: 'Teste' });
    component.createProject();

    http.expectOne(integrationUrl('budget-engine', 'criar-projeto')).flush(
      {
        code: 'INVALID_REQUEST',
        message: 'Dados inválidos.',
        details: { code: ['Já existe um projeto com este código.'] },
      },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(component.saveError()).toContain(
      'Já existe um projeto com este código.',
    );
    expect(component.isSaving()).toBeFalse();
  });
});
