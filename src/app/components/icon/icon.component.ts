import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Ícones de ação do app (traço de 1,6 px, 16 × 16, cor do texto). */
export type IconName =
  | 'plus'
  | 'folder-plus'
  | 'list-plus'
  | 'layers-plus'
  | 'edit'
  | 'trash'
  | 'check'
  | 'close'
  | 'note'
  | 'note-filled';

/**
 * Ícone decorativo: o nome da ação vai no botão que o contém
 * (aria-label e title). Uso: <app-icon name="edit" />.
 */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'app-icon', 'aria-hidden': 'true' },
  template: `
    <svg viewBox="0 0 16 16" width="16" height="16" focusable="false" fill="none" stroke="currentColor"
      stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      @switch (name()) {
        @case ('plus') {
          <path d="M8 3v10M3 8h10" />
        }
        @case ('folder-plus') {
          <path d="M1.8 4.2c0-.6.5-1.1 1.1-1.1h3l1.4 1.6h5.8c.6 0 1.1.5 1.1 1.1v6.3c0 .6-.5 1.1-1.1 1.1H2.9c-.6 0-1.1-.5-1.1-1.1z" />
          <path d="M8 7v4M6 9h4" />
        }
        @case ('list-plus') {
          <path d="M2 4h8M2 8h8M2 12h4M12 9.5v5M9.5 12h5" />
        }
        @case ('layers-plus') {
          <path d="M7 1.8 1.8 4.6 7 7.4l5.2-2.8z" />
          <path d="M1.8 8 7 10.8l2-1.1M1.8 11.4 7 14.2l1.4-.8M12.5 9.5v5M10 12h5" />
        }
        @case ('edit') {
          <path d="M10.6 2.6a1.5 1.5 0 0 1 2.1 0l.7.7a1.5 1.5 0 0 1 0 2.1L6 12.8l-3.4.8.8-3.4z" />
          <path d="m9.6 3.6 2.8 2.8" />
        }
        @case ('trash') {
          <path d="M2.5 4.2h11M6.2 4.2V2.6h3.6v1.6M3.8 4.2l.7 9.2h7l.7-9.2M6.6 6.8v4.4M9.4 6.8v4.4" />
        }
        @case ('check') {
          <path d="m3 8.4 3.2 3.1L13 4.6" />
        }
        @case ('close') {
          <path d="m4 4 8 8M12 4l-8 8" />
        }
        @case ('note') {
          <path d="M3 2.2h7.4L13 4.8v9H3z" />
          <path d="M5.5 7h5M5.5 9.5h5M5.5 12h3" />
        }
        @case ('note-filled') {
          <path d="M3 2.2h7.4L13 4.8v9H3z" fill="currentColor" />
          <path d="M5.5 7h5M5.5 9.5h5M5.5 12h3" stroke="var(--color-surface, #fff)" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      line-height: 0;
    }
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
}
