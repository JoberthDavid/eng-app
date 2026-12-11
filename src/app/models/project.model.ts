import { Budget } from './budget.model';

/*
 * A UF e a data-base ficam em cada orçamento: um mesmo projeto
 * pode ter orçamentos com bases de preço diferentes.
 */
export interface Project {
  id: string;
  code: string;
  description: string;
  budgetCount: number;
  budgets: Budget[];
}
