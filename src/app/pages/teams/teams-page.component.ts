import {
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { Team, TeamService } from '../../services/team.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { refreshView } from '../../core/view/refresh-view';
import { IconComponent } from '../../components/icon/icon.component';

/**
 * Equipes do usuário (/equipes). Qualquer usuário cria uma equipe e entra
 * como administrador; os membros veem os projetos que tiverem a equipe
 * como dona. Membros precisam ter conta (convite pelo admin).
 */
@Component({
  selector: 'app-teams-page',
  imports: [IconComponent, FormsModule],
  templateUrl: './teams-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './teams-page.component.scss',
})
export class TeamsPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly teams = inject(TeamService);

  private readonly auth = inject(AuthService);

  private readonly dialog = inject(ConfirmDialogService);

  list: Team[] = [];

  loading = true;

  error = '';

  notice = '';

  saving = false;

  /** Nova equipe: nome e e-mails (um por linha ou separados por vírgula). */
  newName = '';

  newMembers = '';

  /** E-mail a incluir, por equipe. */
  memberDraft: Record<number, string> = {};

  get myId(): number {
    return Number(this.auth.user()?.id ?? 0);
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.teams.list().pipe(refreshView(this.cdr)).subscribe({
      next: (list) => {
        this.list = list;
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.error = apiErrorMessage(error);
      },
    });
  }

  create(): void {
    const emails = this.newMembers
      .split(/[\s,;]+/)
      .map((email) => email.trim())
      .filter((email) => email.length > 0);
    this.run(this.teams.create(this.newName.trim(), emails), (team) => {
      this.list = [...this.list, team].sort((a, b) =>
        a.name.localeCompare(b.name),
      );
      this.newName = '';
      this.newMembers = '';
      this.notice = `Equipe "${team.name}" criada.`;
      this.refreshUser();
    });
  }

  addMember(team: Team): void {
    const email = (this.memberDraft[team.id] ?? '').trim();
    if (!email) {
      return;
    }
    this.run(this.teams.addMember(team.id, email), (updated) => {
      this.replace(updated);
      this.memberDraft[team.id] = '';
      this.notice = `${email} incluído em ${team.name}.`;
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
        this.run(this.teams.removeMember(team.id, userId), (updated) => {
          if (leaving) {
            this.list = this.list.filter((item) => item.id !== team.id);
            this.notice = `Você saiu de ${team.name}.`;
            this.refreshUser();
          } else {
            this.replace(updated as Team);
          }
        });
      },
      { view: this.cdr },
    );
  }

  removeTeam(team: Team): void {
    this.dialog.confirmThen(
      `Apagar a equipe ${team.name}? Os projetos dela voltam a ser vistos só pelos donos.`,
      () => {
        this.run(this.teams.remove(team.id), () => {
          this.list = this.list.filter((item) => item.id !== team.id);
          this.notice = `Equipe ${team.name} apagada.`;
          this.refreshUser();
        });
      },
      { view: this.cdr },
    );
  }

  private replace(team: Team): void {
    this.list = this.list.map((item) => (item.id === team.id ? team : item));
  }

  /** As equipes entram no JWT pelo /me: atualiza depois de mudar. */
  private refreshUser(): void {
    this.auth.me().pipe(refreshView(this.cdr)).subscribe({ error: () => undefined });
  }

  private run<T>(
    request: import('rxjs').Observable<T>,
    done: (value: T) => void,
  ): void {
    this.saving = true;
    this.error = '';
    this.notice = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (value) => {
        this.saving = false;
        done(value);
      },
      error: (error) => {
        this.saving = false;
        this.error = apiErrorMessage(error);
      },
    });
  }
}
