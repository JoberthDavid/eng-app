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
