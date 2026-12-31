import {
  Routes
} from '@angular/router';


import {
  authGuard
} from './core/auth/auth.guard';

/*
 * Todas as telas carregam sob demanda (loadComponent): o bundle inicial
 * fica só com o layout, o guard e os serviços comuns.
 */

export const routes: Routes = [

  /*
   * ==========================================================
   * ROTAS PÚBLICAS
   * ==========================================================
   */

  {
    path: 'login',
    loadComponent: () => import('./pages/auth/login/login-page.component').then(module => module.LoginPageComponent)
  },

  {
    path: '2fa',
    loadComponent: () => import('./pages/auth/two-factor/two-factor-page.component').then(module => module.TwoFactorPageComponent)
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
    loadComponent: () => import('./pages/projects/projects-page/projects-page.component').then(module => module.ProjectsPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-projetos' }
  },

  {
    path: 'projetos/:id',
    loadComponent: () => import('./pages/projects/project-page/project-page.component').then(module => module.ProjectPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-projetos' }
  },

  {
    path: 'orcamentos',
    loadComponent: () => import('./pages/budgets/budgets-page/budgets-page.component').then(module => module.BudgetsPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-orcamentos' }
  },

  {
    path: 'orcamentos/:budgetId/canteiro',
    loadComponent: () => import('./pages/budget-canteiro/budget-canteiro-page.component').then(module => module.BudgetCanteiroPageComponent),
    canActivate: [authGuard],
    data: { operation: ['budget-engine/consultar-canteiro', 'budget-engine/atualizar-canteiro', 'pricebook-engine/listar-instalacoes-canteiro'] }
  },

  {
    path: 'orcamentos/:budgetId/administracao-local',
    loadComponent: () => import('./pages/budget-local-administration/budget-local-administration-page.component').then(module => module.BudgetLocalAdministrationPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-administracao-local' }
  },

  {
    path: 'orcamentos/:id',
    loadComponent: () => import('./pages/budgets/budget-page/budget-page.component').then(module => module.BudgetPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-orcamento' }
  },

  /*
   * Planos de trabalho (UC12): camada de quantidades sobre a estrutura do
   * orçamento, com cronograma por plano (a mesma tela do cronograma).
   */
  {
    path: 'orcamentos/:budgetId/planos-trabalho',
    loadComponent: () => import('./pages/work-plans/work-plans-page.component').then(module => module.WorkPlansPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-planos-trabalho' }
  },
  {
    path: 'orcamentos/:budgetId/planos-trabalho/:planId/cronograma',
    loadComponent: () => import('./pages/timeline/timeline-page.component').then(module => module.TimelinePageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-cronograma-plano-trabalho' }
  },
  /* Valores de insumo do orçamento (13, passo 1). */
  {
    path: 'orcamentos/:budgetId/valores-insumo',
    loadComponent: () =>
      import('./pages/budget-input-values/budget-input-values-page.component').then(
        module => module.BudgetInputValuesPageComponent
      ),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-valores-insumo' }
  },
  /* Cotações: insumos novos que substituem itens do SICRO no orçamento. */
  {
    path: 'orcamentos/:budgetId/cotacoes',
    loadComponent: () =>
      import('./pages/budget-quotations/budget-quotations-page.component').then(
        module => module.BudgetQuotationsPageComponent
      ),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-substituicoes-insumo' }
  },
  /* Estruturas de composição: editadas na tela da composição (13, passo 2). */
  { path: 'orcamentos/:budgetId/estruturas-composicao', redirectTo: 'orcamentos/:budgetId' },
  { path: 'orcamentos/:budgetId/plano-anual', redirectTo: 'orcamentos/:budgetId/planos-trabalho' },

  {
    path: 'orcamentos/:budgetId/curva-abc',
    loadComponent: () => import('./pages/abc/compositions/abc-compositions-page.component').then(module => module.AbcCompositionsPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/curva-abc-composicoes' }
  },

  {
    path: 'orcamentos/:budgetId/composicoes/:code',
    loadComponent: () => import('./pages/compositions/composition-page/composition-page.component').then(module => module.CompositionPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-orcamento' }
  },

  {
    path: 'materiais',
    loadComponent: () => import('./pages/materials/materials-page/materials-page.component').then(module => module.MaterialsPageComponent),
    canActivate: [authGuard],
    data: { operation: 'pricebook-engine/buscar-valores-monetarios' }
  },

  {
    path: 'cotacao-materiais',
    loadComponent: () => import('./pages/materials/materials-quotation/materials-quotation-page.component').then(module => module.MaterialsQuotationPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-cotacoes' }
  },

  {
    path: 'materiais-asfalticos',
    loadComponent: () => import('./pages/materials/bituminous-materials/bituminous-materials-page.component').then(module => module.BituminousMaterialsPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-materiais-asfalticos' }
  },

  {
    path: 'ner',
    loadComponent: () => import('./pages/brush-cutting/ner-page/ner-page.component')
      .then(m => m.NerPageComponent),
    canActivate: [authGuard],
    data: { operation: ['budget-engine/criar-calculo-ner', 'budget-engine/consultar-ner-orcamento'] }
  },

  {
    path: 'bdi',
    loadComponent: () => import('./pages/bdi/bdi-page/bdi-page.component').then(module => module.BdiPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-bdis' }
  },

  {
    path: 'bdi/:id',
    loadComponent: () => import('./pages/bdi/bdi-page/bdi-page.component').then(module => module.BdiPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/atualizar-bdi' }
  },

  // A demonstração do FIT saiu: o FIT agora é de cada orçamento (UC9).
  { path: 'fit', redirectTo: 'orcamentos' },

  {
    path: 'ocorrencias',
    loadComponent: () => import('./pages/materials/occurrences-map/occurrences-page/occurrences-page.component').then(module => module.OccurrencesPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-fornecedores' }
  },

  /*
   * A tela antiga de transportes (demonstração) saiu: os transportes de
   * materiais e a mobilização de equipamentos ficam dentro do orçamento.
   */
  { path: 'transportes', redirectTo: 'orcamentos' },

  {
    path: 'orcamentos/:budgetId/cronograma',
    loadComponent: () => import('./pages/timeline/timeline-page.component').then(module => module.TimelinePageComponent),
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

  /* Itens próprios (UC-19): cadastro e preço por projeto. */
  {
    path: 'itens-proprios',
    loadComponent: () => import('./pages/own-items/own-items-page.component')
      .then(m => m.OwnItemsPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-itens-proprios' }
  },
  {
    path: 'itens-proprios/:id/estrutura',
    loadComponent: () => import('./pages/own-items/own-composition/own-composition-page.component')
      .then(m => m.OwnCompositionPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-estrutura-composicao-propria' }
  },
  {
    path: 'projetos/:id/itens-proprios',
    loadComponent: () => import('./pages/projects/project-own-prices/project-own-prices-page.component')
      .then(m => m.ProjectOwnPricesPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-precos-itens-proprios' }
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
    loadComponent: () => import('./pages/budget-bdi/budget-bdi-page.component').then(module => module.BudgetBdiPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-bdis-orcamento' }
  },

  {
    path: 'orcamentos/:budgetId/materiais-asfalticos',
    loadComponent: () => import('./pages/materials/bituminous-materials/bituminous-materials-page.component').then(module => module.BituminousMaterialsPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-materiais-asfalticos' }
  },

  {
    path: 'orcamentos/:budgetId/mobilizacao',
    loadComponent: () => import('./pages/budget-mobilization/budget-mobilization-page.component').then(module => module.BudgetMobilizationPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-mobilizacao-orcamento' }
  },

  {
    path: 'orcamentos/:budgetId/relatorios',
    loadComponent: () => import('./pages/budget-reports/budget-reports-page.component').then(module => module.BudgetReportsPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/listar-relatorios-orcamento' }
  },

  {
    path: 'orcamentos/:budgetId/fit',
    loadComponent: () => import('./pages/budget-fit/budget-fit-page.component').then(module => module.BudgetFitPageComponent),
    canActivate: [authGuard],
    data: { operation: 'budget-engine/consultar-fit-orcamento' }
  },

  {
    path: 'orcamentos/:budgetId/transportes',
    loadComponent: () => import('./pages/budget-transports/budget-transports-page.component').then(module => module.BudgetTransportsPageComponent),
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
    redirectTo: 'orcamentos/:budgetId/planos-trabalho'
  },
  { path: 'abc/:budgetId', redirectTo: 'orcamentos/:budgetId/curva-abc' },
  { path: 'timeline/:budgetId', redirectTo: 'orcamentos/:budgetId/cronograma' },
  { path: 'materials', redirectTo: 'materiais' },
  { path: 'materials-quotation', redirectTo: 'cotacao-materiais' },
  { path: 'bituminous-materials', redirectTo: 'materiais-asfalticos' },
  { path: 'occurrences', redirectTo: 'ocorrencias' },
  { path: 'logistics', redirectTo: 'orcamentos' },


  /*
   * Qualquer outro endereço: página "não encontrada" (sempre a última).
   */
  {
    path: '**',
    loadComponent: () => import('./pages/not-found/not-found-page.component')
      .then(module => module.NotFoundPageComponent)
  }

];
