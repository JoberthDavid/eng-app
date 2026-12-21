import { Injectable, signal } from '@angular/core';

/** Projeto aberto (código e descrição) para o breadcrumb. */
export interface ContextProject {
  id: string;
  code: string;
  description: string;
}

/** Orçamento aberto para o breadcrumb. */
export interface ContextBudget {
  id: string;
  description: string;
  projectId: string | null;
}

/**
 * Projeto e orçamento abertos. O menu lateral já os carrega (pela URL) e
 * grava aqui; o breadcrumb da barra superior só lê. Nenhuma consulta nova.
 */
@Injectable({ providedIn: 'root' })
export class NavigationContextService {
  readonly project = signal<ContextProject | null>(null);

  readonly budget = signal<ContextBudget | null>(null);
}
