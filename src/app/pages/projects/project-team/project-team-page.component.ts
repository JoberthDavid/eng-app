import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { Project } from '../../../models/project.model';
import { ProjectService } from '../../../services/project.service';
import { Team, TeamService } from '../../../services/team.service';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';
import { refreshView } from '../../../core/view/refresh-view';
import { IconComponent } from '../../../components/icon/icon.component';

/**
 * Equipe do projeto (/projetos/:id/equipe): qual equipe é dona do projeto
 * (os membros dela veem o projeto) e quem está nela. Só o dono do projeto
 * troca a equipe; só o administrador da equipe inclui ou retira membros.
 */
@Component({
  selector: 'app-project-team-page',
  imports: [IconComponent, FormsModule, RouterLink],
  templateUrl: './project-team-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: '../../teams/teams-page.component.scss',
})
export class ProjectTeamPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly route = inject(ActivatedRoute);
  private readonly projects = inject(ProjectService);
  private readonly teams = inject(TeamService);

  private readonly dialog = inject(ConfirmDialogService);
  private readonly auth = inject(AuthService);

  readonly project = signal<Project | null>(null);
  readonly myTeams = signal<Team[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');

  /** Equipe escolhida no seletor (null = só o dono vê). */
  selectedTeamId: number | null = null;

  newName = '';
  newMembers = '';
  memberDraft = '';

  /** Equipe dona do projeto, se o usuário participa dela. */
  readonly currentTeam = computed(() => {
    const teamId = this.project()?.teamId ?? null;
    return teamId === null
      ? null
      : (this.myTeams().find((team) => team.id === teamId) ?? null);
  });

  /** Só o dono (ou superusuário) muda a equipe; o budget-engine confere. */
  readonly canChangeTeam = computed(() => {
    const user = this.auth.user();
    const project = this.project();
    return (
      !!user &&
      !!project &&
      (!!user.is_superuser ||
        String(project.ownerUserId ?? '') === String(user.id))
    );
  });

  get myId(): number {
    return Number(this.auth.user()?.id ?? 0);
  }

  ngOnInit(): void {
    const projectId = this.route.snapshot.paramMap.get('id') ?? '';
    this.projects.loadProject(projectId).pipe(refreshView(this.cdr)).subscribe({
      next: (project) => {
        this.project.set(project);
        this.selectedTeamId = project.teamId ?? null;
        this.loading.set(false);
      },
      error: (error) => {
        this.error.set(apiErrorMessage(error));
        this.loading.set(false);
      },
    });
    this.teams.list().pipe(refreshView(this.cdr)).subscribe({
      next: (list) => this.myTeams.set(list),
      error: (error) => this.error.set(apiErrorMessage(error)),
    });
  }

  teamLabel(teamId: number | null | undefined): string {
    if (teamId === null || teamId === undefined) {
      return 'Nenhuma — só o dono vê o projeto';
    }
    return (
      this.myTeams().find((team) => team.id === teamId)?.name ??
      `Equipe ${teamId}`
    );
  }

  saveTeam(): void {
    this.assign(
      this.selectedTeamId === null ? null : Number(this.selectedTeamId),
    );
  }

  /** Cria a equipe (o usuário entra como administrador) e a põe no projeto. */
  createTeam(): void {
    const name = this.newName.trim();
    if (!name) {
      return;
    }
    const emails = this.newMembers
      .split(/[\s,;]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    this.run(this.teams.create(name, emails), (team) => {
      this.myTeams.update((list) => [...list, team]);
      this.newName = '';
      this.newMembers = '';
      this.auth.me().pipe(refreshView(this.cdr)).subscribe({ error: () => undefined });
      this.assign(team.id);
    });
  }

  addMember(team: Team): void {
    const email = this.memberDraft.trim();
    if (!email) {
      return;
    }
    this.run(this.teams.addMember(team.id, email), (updated) => {
      this.replace(updated);
      this.memberDraft = '';
      this.notice.set(`${email} agora faz parte da equipe ${updated.name}.`);
    });
  }

  removeMember(team: Team, userId: number): void {
    const leaving = userId === this.myId;
    const question = leaving
      ? `Sair da equipe ${team.name}?`
      : 'Retirar este membro da equipe?';
    this.dialog.confirmThen(
      question,
      () => {
        this.run(this.teams.removeMember(team.id, userId), () => {
          if (leaving) {
            this.myTeams.update((list) =>
              list.filter((item) => item.id !== team.id),
            );
            this.auth.me().pipe(refreshView(this.cdr)).subscribe({ error: () => undefined });
          } else {
            this.replace({
              ...team,
              members: team.members.filter((member) => member.user_id !== userId),
            });
          }
        });
      },
      { view: this.cdr },
    );
  }

  private assign(teamId: number | null): void {
    const project = this.project();
    if (!project) {
      return;
    }
    if (teamId === (project.teamId ?? null)) {
      this.notice.set('A equipe do projeto já é essa.');
      return;
    }
    this.run(
      this.projects.updateProject(project.id, {
        code: project.code,
        description: project.description,
        teamId,
      }),
      (updated) => {
        this.project.set({ ...updated });
        this.selectedTeamId = updated.teamId ?? null;
        this.notice.set(
          `Equipe do projeto: ${this.teamLabel(updated.teamId)}.`,
        );
      },
    );
  }

  private replace(team: Team): void {
    this.myTeams.update((list) =>
      list.map((item) => (item.id === team.id ? team : item)),
    );
  }

  private run<T>(request: Observable<T>, done: (value: T) => void): void {
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (value) => {
        this.saving.set(false);
        done(value);
      },
      error: (error) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error));
      },
    });
  }
}
