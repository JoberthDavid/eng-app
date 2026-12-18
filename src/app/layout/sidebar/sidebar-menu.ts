import { IsActiveMatchOptions, Params } from '@angular/router';

/*
 * Itens do menu lateral, declarados aqui em vez de repetidos no template.
 *
 * Cada item diz a operação do manifold que libera a tela (a mesma do
 * guard da rota). Sem operação, a tela vale para todo usuário logado.
 * O gateway confere de novo: o menu só esconde.
 */

export interface NavItem {
  label: string;
  link: string | readonly (string | number)[];
  queryParams?: Params;
  /** Basta uma delas; vazio ou ausente: todo usuário logado. */
  operations?: readonly string[];
  testId: string;
  /** Regra de item ativo; padrão MATCH_PAGE. */
  match?: IsActiveMatchOptions;
}

export interface NavGroup {
  /** Subtítulo do grupo; null para itens sem grupo. */
  label: string | null;
  items: NavItem[];
}

/** Menu do orçamento aberto: o link dos serviços e os grupos de telas. */
export interface BudgetMenu {
  overview: NavItem;
  groups: NavGroup[];
}

/**
 * Ativo só nesta tela e sem parâmetros de consulta: /ner não acende em
 * /ner?orcamento=12 (lá acende o "NER do orçamento").
 */
export const MATCH_PAGE: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'exact',
  fragment: 'ignored',
  matrixParams: 'ignored',
};

/**
 * Ativo nesta tela com estes parâmetros, aceitando outros: a composição
 * do S1 não acende quando a aberta é a do S2 (?servico=), e a escolha na
 * estrutura (?no=) não apaga o destaque.
 */
export const MATCH_PAGE_WITH_QUERY: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'subset',
  fragment: 'ignored',
  matrixParams: 'ignored',
};

/** Ativo nesta tela e nas de baixo dela (/bdi/5 acende "BDIs cadastrados"). */
export const MATCH_SECTION: IsActiveMatchOptions = {
  paths: 'subset',
  queryParams: 'ignored',
  fragment: 'ignored',
  matrixParams: 'ignored',
};

/** Projetos e orçamentos (sempre no topo). */
export const GLOBAL_ITEMS: readonly NavItem[] = [
  {
    label: 'Projetos',
    link: '/projetos',
    operations: ['budget-engine/listar-projetos'],
    testId: 'nav-projects',
  },
  {
    label: 'Orçamentos',
    link: '/orcamentos',
    operations: ['budget-engine/listar-orcamentos'],
    testId: 'nav-budgets',
  },
];

/** Páginas gerais, fora de um orçamento (grupo recolhível no fim). */
export const REFERENCE_ITEMS: readonly NavItem[] = [
  {
    label: 'Materiais (SICRO)',
    link: '/materiais',
    operations: ['pricebook-engine/buscar-valores-monetarios'],
    testId: 'nav-materials',
  },
  {
    label: 'Ocorrências e fornecedores',
    link: '/ocorrencias',
    operations: ['budget-engine/listar-fornecedores'],
    testId: 'nav-occurrences',
  },
  {
    label: 'BDIs cadastrados',
    link: '/bdi',
    operations: ['budget-engine/listar-bdis'],
    testId: 'nav-bdi',
    match: { ...MATCH_SECTION, queryParams: 'exact' },
  },
  {
    label: 'Cálculo de NER',
    link: '/ner',
    operations: ['budget-engine/criar-calculo-ner'],
    testId: 'nav-ner',
  },
  {
    label: 'Itens próprios',
    link: '/itens-proprios',
    operations: ['budget-engine/listar-itens-proprios'],
    testId: 'nav-own-items',
  },
  {
    label: 'Cotações de materiais',
    link: '/cotacao-materiais',
    operations: ['budget-engine/listar-cotacoes'],
    testId: 'nav-quotations',
  },
  // Equipes são de cada usuário no manifold: valem para todos.
  { label: 'Equipes de usuários', link: '/equipes', testId: 'nav-teams' },
];

/** Telas das páginas gerais: o grupo abre sozinho nelas. */
export function isReferenceUrl(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return REFERENCE_ITEMS.some(
    (item) =>
      typeof item.link === 'string' &&
      (path === item.link || path.startsWith(item.link + '/')),
  );
}

export function projectItems(projectId: string): NavItem[] {
  return [
    {
      label: 'Visão geral',
      link: ['/projetos', projectId],
      operations: ['budget-engine/listar-projetos'],
      testId: 'project-nav-overview',
    },
    {
      label: 'Equipe do projeto',
      link: ['/projetos', projectId, 'equipe'],
      operations: ['budget-engine/listar-projetos'],
      testId: 'project-nav-team',
      match: MATCH_SECTION,
    },
    {
      label: 'Preços dos itens próprios',
      link: ['/projetos', projectId, 'itens-proprios'],
      operations: ['budget-engine/listar-precos-itens-proprios'],
      testId: 'project-nav-own-prices',
    },
  ];
}

export function budgetMenu(budgetId: string): BudgetMenu {
  const page = (
    label: string,
    segment: string,
    operation: string,
    testId: string,
  ): NavItem => ({
    label,
    link: ['/orcamentos', budgetId, segment],
    operations: [operation],
    testId,
    match: MATCH_SECTION,
  });

  return {
    overview: {
      label: 'Serviços e composições',
      link: ['/orcamentos', budgetId],
      operations: ['budget-engine/consultar-orcamento'],
      testId: 'budget-nav-overview',
      match: { ...MATCH_PAGE, queryParams: 'ignored' },
    },
    groups: [
      // Logo depois dos serviços do orçamento, sem subtítulo.
      {
        label: null,
        items: [
          page('Plano de trabalho', 'planos-trabalho', 'budget-engine/listar-planos-trabalho', 'budget-nav-work-plans'),
        ],
      },
      {
        label: 'Preços',
        items: [
          page('BDI do orçamento', 'bdi', 'budget-engine/listar-bdis-orcamento', 'budget-nav-bdi'),
          {
            label: 'NER do orçamento',
            link: '/ner',
            queryParams: { orcamento: budgetId },
            operations: ['budget-engine/consultar-ner-orcamento'],
            testId: 'budget-nav-ner',
            match: MATCH_PAGE_WITH_QUERY,
          },
          {
            label: 'Cotações do orçamento',
            link: '/cotacao-materiais',
            queryParams: { orcamento: budgetId },
            operations: ['budget-engine/listar-cotacoes-orcamento'],
            testId: 'budget-nav-quotations',
            match: MATCH_PAGE_WITH_QUERY,
          },
          page(
            'Valores de insumo',
            'valores-insumo',
            'budget-engine/listar-valores-insumo',
            'budget-nav-input-values',
          ),
          page(
            'Estruturas de composição',
            'estruturas-composicao',
            'budget-engine/listar-estruturas-composicao',
            'budget-nav-structures',
          ),
          page(
            'Materiais asfálticos',
            'materiais-asfalticos',
            'budget-engine/consultar-materiais-asfalticos',
            'budget-nav-asphalt',
          ),
          page('FIT', 'fit', 'budget-engine/consultar-fit-orcamento', 'budget-nav-fit'),
        ],
      },
      {
        label: 'Logística',
        items: [
          page(
            'Transportes',
            'transportes',
            'budget-engine/consultar-transportes-orcamento',
            'budget-nav-transports',
          ),
          page(
            'Mobilização',
            'mobilizacao',
            'budget-engine/consultar-mobilizacao-orcamento',
            'budget-nav-mobilization',
          ),
        ],
      },
      {
        label: 'Análises',
        items: [
          page('Cronograma', 'cronograma', 'budget-engine/consultar-cronograma', 'budget-nav-schedule'),
          page('Curva ABC', 'curva-abc', 'budget-engine/curva-abc-composicoes', 'budget-nav-abc'),
        ],
      },
      {
        label: 'Revisão',
        items: [
          page(
            'Comentários',
            'comentarios',
            'budget-engine/listar-comentarios-orcamento',
            'budget-nav-comments',
          ),
        ],
      },
    ],
  };
}

/** Só os itens liberados; grupos que ficaram vazios somem. */
export function allowedItems(
  items: readonly NavItem[],
  can: (operation: string) => boolean,
): NavItem[] {
  return items.filter(
    (item) => !item.operations?.length || item.operations.some((operation) => can(operation)),
  );
}

export function allowedGroups(
  groups: readonly NavGroup[],
  can: (operation: string) => boolean,
): NavGroup[] {
  return groups
    .map((group) => ({ ...group, items: allowedItems(group.items, can) }))
    .filter((group) => group.items.length > 0);
}

/*
 * Contexto aberto, lido da URL.
 */

/**
 * Orçamento aberto na URL: /orcamentos/:id/... ou ?orcamento=:id (NER,
 * cotações e BDI abertos a partir do orçamento). Sem orçamento, o menu do
 * orçamento some.
 */
export function budgetIdFromUrl(url: string): string | null {
  const [path, query = ''] = url.split('#')[0].split('?');
  const inPath = /^\/orcamentos\/(\d+)(?:\/|$)/.exec(path);

  if (inPath) {
    return inPath[1];
  }

  const inQuery = new URLSearchParams(query).get('orcamento');

  return inQuery && /^\d+$/.test(inQuery) ? inQuery : null;
}

/** Projeto aberto na URL: /projetos/:id/... */
export function projectIdFromUrl(url: string): string | null {
  const match = /^\/projetos\/(\d+)(?:\/|\?|#|$)/.exec(url);
  return match ? match[1] : null;
}

/** Serviço de onde a composição foi aberta (?servico=). */
export function serviceIdFromUrl(url: string): string | null {
  const query = url.split('#')[0].split('?')[1] ?? '';
  return new URLSearchParams(query).get('servico');
}
