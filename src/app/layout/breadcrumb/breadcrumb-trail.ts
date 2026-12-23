import { Params } from '@angular/router';

import {
  ContextBudget,
  ContextProject,
} from '../../core/navigation/navigation-context.service';
import {
  REFERENCE_ITEMS,
  budgetIdFromUrl,
  budgetMenu,
  projectIdFromUrl,
  projectItems,
} from '../sidebar/sidebar-menu';

/** Um nível do breadcrumb; o último (tela atual) não tem link. */
export interface Crumb {
  label: string;
  link?: (string | number)[];
  queryParams?: Params;
}

export interface TrailContext {
  project: ContextProject | null;
  budget: ContextBudget | null;
}

/** Telas gerais (fora de projeto e orçamento): prefixo → título. */
const GENERAL_PAGES: [string, string][] = [
  ['/projetos', 'Projetos'],
  ['/orcamentos', 'Orçamentos'],
  ['/cotacao-materiais', 'Pesquisa de preços de materiais'],
  ['/materiais-asfalticos', 'Materiais asfálticos'],
  ['/materiais', 'Materiais (SICRO)'],
  // Sem link no menu: aberto só do orçamento (?orcamento=) ou pelo endereço.
  ['/ner', 'Cálculo de NER'],
  ...REFERENCE_ITEMS.filter((item) => typeof item.link === 'string').map(
    (item) => [item.link as string, item.label] as [string, string],
  ),
];

/** Telas do orçamento abertas com ?orcamento= (fora de /orcamentos/:id). */
const BUDGET_QUERY_PAGES: [string, string][] = [
  ['/ner', 'NER do orçamento'],
  ['/cotacao-materiais', 'Pesquisa de preços de materiais'],
  ['/materiais-asfalticos', 'Materiais asfálticos'],
  ['/bdi', 'BDI'],
];

function splitUrl(url: string): { path: string } {
  const [path] = url.split('#')[0].split('?');
  return { path: path.replace(/\/+$/, '') || '/' };
}

function projectCrumbs(projectId: string, context: TrailContext): Crumb[] {
  const project = context.project?.id === projectId ? context.project : null;
  return [
    { label: 'Projetos', link: ['/projetos'] },
    { label: project?.code || `Projeto ${projectId}`, link: ['/projetos', projectId] },
  ];
}

function budgetCrumbs(budgetId: string, context: TrailContext): Crumb[] {
  const budget = context.budget?.id === budgetId ? context.budget : null;
  const projectId = budget?.projectId ?? null;
  const head: Crumb[] = projectId
    ? projectCrumbs(projectId, context)
    : [{ label: 'Orçamentos', link: ['/orcamentos'] }];
  return [
    ...head,
    { label: budget?.description || `Orçamento ${budgetId}`, link: ['/orcamentos', budgetId] },
  ];
}

/** Título de uma tela do orçamento pelo segmento (/orcamentos/:id/<segmento>). */
function budgetSectionLabel(budgetId: string, segment: string): string | null {
  const menu = budgetMenu(budgetId);
  for (const item of [menu.overview, ...menu.groups.flatMap((group) => group.items)]) {
    if (Array.isArray(item.link) && item.link[2] === segment) {
      return item.label;
    }
  }
  return null;
}

/** O último nível é a tela atual: sem link. */
function current(crumbs: Crumb[]): Crumb[] {
  if (!crumbs.length) {
    return crumbs;
  }
  const last = crumbs[crumbs.length - 1];
  return [...crumbs.slice(0, -1), { label: last.label }];
}

/**
 * Breadcrumb da URL: só telas e destinos que já existem. Os nomes do projeto
 * e do orçamento vêm do que o menu lateral carregou; enquanto não chegam,
 * aparece "Projeto 3" / "Orçamento 12".
 */
export function breadcrumbTrail(url: string, context: TrailContext): Crumb[] {
  const { path } = splitUrl(url);
  const segments = path.split('/').filter(Boolean);

  // /orcamentos/:id/...
  if (segments[0] === 'orcamentos' && /^\d+$/.test(segments[1] ?? '')) {
    const budgetId = segments[1];
    const trail = budgetCrumbs(budgetId, context);
    const [section, detail, sub] = segments.slice(2);
    if (!section) {
      return current(trail);
    }
    if (section === 'composicoes' && detail) {
      return current([...trail, { label: `Composição ${decodeURIComponent(detail)}` }]);
    }
    const label = budgetSectionLabel(budgetId, section) ?? section;
    if (section === 'planos-trabalho' && detail && sub === 'cronograma') {
      return current([
        ...trail,
        { label, link: ['/orcamentos', budgetId, section], queryParams: { plano: detail } },
        { label: 'Cronograma do plano' },
      ]);
    }
    return current([...trail, { label }]);
  }

  // Telas do orçamento abertas com ?orcamento=
  const budgetId = budgetIdFromUrl(url);
  if (budgetId) {
    const page = BUDGET_QUERY_PAGES.find(([prefix]) => path === prefix || path.startsWith(prefix + '/'));
    if (page) {
      return current([...budgetCrumbs(budgetId, context), { label: page[1] }]);
    }
  }

  // /projetos/:id/...
  const projectId = projectIdFromUrl(url);
  if (projectId) {
    const trail = projectCrumbs(projectId, context);
    const section = segments[2];
    if (!section) {
      return current(trail);
    }
    const item = projectItems(projectId).find(
      (entry) => Array.isArray(entry.link) && entry.link[2] === section,
    );
    return current([...trail, { label: item?.label ?? section }]);
  }

  // Detalhe de uma tela geral: /bdi/:id, /itens-proprios/:id/estrutura
  if (segments[0] === 'bdi' && segments[1]) {
    return current([{ label: 'BDIs cadastrados', link: ['/bdi'] }, { label: 'BDI' }]);
  }
  if (segments[0] === 'itens-proprios' && segments[1]) {
    return current([{ label: 'Itens próprios', link: ['/itens-proprios'] }, { label: 'Estrutura da composição própria' }]);
  }

  const page = GENERAL_PAGES.find(([prefix]) => path === prefix);
  return page ? current([{ label: page[1] }]) : [];
}
