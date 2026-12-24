import { ApiBudgetSiteMap } from './budget-site-map.component';

/** Resposta vazia de consultar-mapa-canteiro, para os specs das telas com o mapa. */
export const SITE_MAP_EMPTY: ApiBudgetSiteMap = {
  budget_id: 1,
  site: { latitude: null, longitude: null },
  ner: null,
  origins: [],
  messages: [],
};
