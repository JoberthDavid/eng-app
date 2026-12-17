import {
  Routes
} from '@angular/router';


/*
 * ============================================================
 * AUTENTICAÇÃO
 * ============================================================
 */

import {
  LoginPageComponent
} from './pages/auth/login/login-page.component';

import {
  TwoFactorPageComponent
} from './pages/auth/two-factor/two-factor-page.component';

import {
  authGuard
} from './core/auth/auth.guard';


/*
 * ============================================================
 * PÁGINAS EXISTENTES
 * ============================================================
 */

import {
  ProjectsPageComponent
} from './pages/projects/projects-page/projects-page.component';

import {
  ProjectPageComponent
} from './pages/projects/project-page/project-page.component';

import {
  BudgetsPageComponent
} from './pages/budgets/budgets-page/budgets-page.component';

import {
  BudgetPageComponent
} from './pages/budgets/budget-page/budget-page.component';


import {
  BudgetBdiPageComponent
} from './pages/budget-bdi/budget-bdi-page.component';

import {
  BudgetTransportsPageComponent
} from './pages/budget-transports/budget-transports-page.component';

import {
  CompositionPageComponent
} from './pages/compositions/composition-page/composition-page.component';

import {
  MaterialsPageComponent
} from './pages/materials/materials-page/materials-page.component';

import {
  MaterialsQuotationPageComponent
} from './pages/materials/materials-quotation/materials-quotation.component';

import {
  BituminousMaterialsComponent
} from './pages/materials/bituminous-materials/bituminous-materials.component';


import {
  BdiPageComponent
} from './pages/bdi/bdi-page/bdi-page.component';

import {
  FitPageComponent
} from './pages/fit/fit-page/fit-page.component';

import {
  AbcCompositionsPageComponent
} from './pages/abc/compositions/abc-compositions-page.component';

import {
  OccurrencesPageComponent
} from './pages/materials/occurrences-map/occurrences-page/occurrences-page.component';

import {
  TransportsPageComponent
} from './pages/transports/transports-page.component';

import {
  TimelinePageComponent
} from './pages/timeline/timeline-page.component';

import {
  AnnualWorkPlanBudgetPageComponent
} from './pages/annual-work-plan-budget/annual-work-plan-budget-page.component';


export const routes: Routes = [

  /*
   * ==========================================================
   * ROTAS PÚBLICAS
   * ==========================================================
   */

  {
    path: 'login',
    component: LoginPageComponent
  },

  {
    path: '2fa',
    component: TwoFactorPageComponent
  },

  // Links dos e-mails de convite e de redefinição de senha.
  {
    path: 'convite',
    loadComponent: () => import('./pages/auth/password/password-pages')
      .then(m => m.InvitePageComponent)
  },

  {
    path: 'esqueci-senha',
    loadComponent: () => import('./pages/auth/password/password-pages')
      .then(m => m.ForgotPasswordPageComponent)
  },

  {
    path: 'redefinir-senha',
    loadComponent: () => import('./pages/auth/password/password-pages')
      .then(m => m.ResetPasswordPageComponent)
  },


  /*
   * ==========================================================
   * ROTA RAIZ
   * ==========================================================
   *
   * A raiz leva para projetos.
   *
   * Se o usuário não estiver autenticado, o AuthGuard
   * interceptará a navegação e levará para /login.
   */

  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'projetos'
  },


  /*
   * ==========================================================
   * ROTAS PROTEGIDAS
   * ==========================================================
   */

  {
    path: 'projetos',
    component: ProjectsPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-projetos' }
  },

  {
    path: 'projetos/:id',
    component: ProjectPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-projetos' }
  },

  {
    path: 'orcamentos',
    component: BudgetsPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-orcamentos' }
  },

  {
    path: 'orcamentos/:id',
    component: BudgetPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-orcamento' }
  },

  {
    path: 'orcamentos/:budgetId/plano-anual',
    component: AnnualWorkPlanBudgetPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-orcamento' }
  },

  {
    path: 'orcamentos/:budgetId/curva-abc',
    component: AbcCompositionsPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/curva-abc-composicoes' }
  },

  {
    path: 'orcamentos/:budgetId/composicoes/:code',
    component: CompositionPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-orcamento' }
  },

  {
    path: 'materiais',
    component: MaterialsPageComponent,
    canActivate: [authGuard],
    data: { operation: 'pricebook-engine/buscar-valores-monetarios' }
  },

  {
    path: 'cotacao-materiais',
    component: MaterialsQuotationPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-cotacoes' }
  },

  {
    path: 'materiais-asfalticos',
    component: BituminousMaterialsComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-materiais-asfalticos' }
  },

  {
    path: 'ner',
    loadComponent: () => import('./pages/brush_cutting/ner-page/ner-page.component')
      .then(m => m.NerPageComponent),
    canActivate: [authGuard],
    data: { operation: ['budget-engine/criar-calculo-ner', 'budget-engine/consultar-ner-orcamento'] }
  },

  {
    path: 'bdi',
    component: BdiPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-bdis' }
  },

  {
    path: 'bdi/:id',
    component: BdiPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/atualizar-bdi' }
  },

  {
    path: 'fit',
    component: FitPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-projetos' }
  },

  {
    path: 'ocorrencias',
    component: OccurrencesPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-fornecedores' }
  },

  {
    path: 'transportes',
    component: TransportsPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-projetos' }
  },

  {
    path: 'orcamentos/:budgetId/cronograma',
    component: TimelinePageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-cronograma' }
  },

  {
    path: 'orcamentos/:budgetId/comentarios',
    loadComponent: () => import('./pages/budget-comments/budget-comments-page.component')
      .then(m => m.BudgetCommentsPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-comentarios-orcamento' }
  },

  {
    path: 'projetos/:id/equipe',
    loadComponent: () => import('./pages/projects/project-team/project-team-page.component')
      .then(m => m.ProjectTeamPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-projetos' }
  },

  {
    path: 'equipes',
    loadComponent: () => import('./pages/teams/teams-page.component')
      .then(m => m.TeamsPageComponent),
    canActivate: [authGuard]
  },

  {
    path: 'orcamentos/:budgetId/bdi',
    component: BudgetBdiPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-bdis-orcamento' }
  },

  {
    path: 'orcamentos/:budgetId/materiais-asfalticos',
    component: BituminousMaterialsComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-materiais-asfalticos' }
  },

  {
    path: 'orcamentos/:budgetId/transportes',
    component: BudgetTransportsPageComponent,
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-transportes-orcamento' }
  },


  /*
   * ==========================================================
   * ROTAS ANTIGAS (EM INGLÊS)
   * ==========================================================
   *
   * Redirecionam para as rotas em português, para não
   * quebrar favoritos e links salvos.
   */

  { path: 'projects', redirectTo: 'projetos' },
  { path: 'projects/:id', redirectTo: 'projetos/:id' },
  { path: 'budgets', redirectTo: 'orcamentos' },
  { path: 'budgets/:id', redirectTo: 'orcamentos/:id' },
  {
    path: 'budgets/:budgetId/compositions/:code',
    redirectTo: 'orcamentos/:budgetId/composicoes/:code'
  },
  {
    path: 'annual-work-plan-budget/:budgetId',
    redirectTo: 'orcamentos/:budgetId/plano-anual'
  },
  { path: 'abc/:budgetId', redirectTo: 'orcamentos/:budgetId/curva-abc' },
  { path: 'timeline/:budgetId', redirectTo: 'orcamentos/:budgetId/cronograma' },
  { path: 'materials', redirectTo: 'materiais' },
  { path: 'materials-quotation', redirectTo: 'cotacao-materiais' },
  { path: 'bituminous-materials', redirectTo: 'materiais-asfalticos' },
  { path: 'occurrences', redirectTo: 'ocorrencias' },
  { path: 'logistics', redirectTo: 'transportes' },


  /*
   * Qualquer outro endereço: página "não encontrada" (sempre a última).
   */
  {
    path: '**',
    loadComponent: () => import('./pages/not-found/not-found-page.component')
      .then(module => module.NotFoundPageComponent)
  }

];
