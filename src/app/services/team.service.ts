import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

import { manifoldUrl } from '../core/api/api-url';


export interface TeamMember {
  user_id: number;
  email: string;
  name: string;
  is_admin: boolean;
}

export interface Team {
  id: number;
  name: string;
  /** O usuário logado administra a equipe. */
  is_admin: boolean;
  members: TeamMember[];
}


/**
 * Equipes (manifold-api, /api/auth/teams/). Uma equipe pode ser dona de
 * projetos: os membros veem os projetos dela. Quem cria administra.
 */
@Injectable({ providedIn: 'root' })
export class TeamService {

  private readonly http = inject(HttpClient);

  list(): Observable<Team[]> {
    return this.http.get<Team[]>(manifoldUrl('/api/auth/teams/'));
  }

  create(name: string, memberEmails: string[]): Observable<Team> {
    return this.http.post<Team>(manifoldUrl('/api/auth/teams/'), { name, member_emails: memberEmails });
  }

  rename(teamId: number, name: string): Observable<Team> {
    return this.http.patch<Team>(manifoldUrl(`/api/auth/teams/${teamId}/`), { name });
  }

  remove(teamId: number): Observable<unknown> {
    return this.http.delete(manifoldUrl(`/api/auth/teams/${teamId}/`));
  }

  addMember(teamId: number, email: string, isAdmin = false): Observable<Team> {
    return this.http.post<Team>(manifoldUrl(`/api/auth/teams/${teamId}/members/`), { email, is_admin: isAdmin });
  }

  removeMember(teamId: number, userId: number): Observable<unknown> {
    return this.http.delete(manifoldUrl(`/api/auth/teams/${teamId}/members/${userId}/`));
  }
}
