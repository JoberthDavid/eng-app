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
  | 'note-filled'
  | 'copy-props'
  | 'download'
  | 'link'
  | 'unlink'
  | 'calculator'
  | 'replace'
  | 'undo'
  | 'paste';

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
        @case ('download') {
          <!-- seta descendo até a base: baixar o arquivo -->
          <path d="M8 2v8.2M4.8 7l3.2 3.2L11.2 7" />
          <path d="M2.6 13.6h10.8" />
        }
        @case ('copy-props') {
          <!-- rolo de pintura (pincel de formatação): copiar propriedades -->
          <rect x="2.4" y="2" width="9" height="3.6" rx=".8" />
          <path d="M11.4 3.8h1.4c.4 0 .7.3.7.7v2.1c0 .4-.3.7-.7.7H8v2.2" />
          <rect x="7" y="9.5" width="2" height="4.6" rx=".6" />
        }
        @case ('link') {
          <!-- corrente: dois elos unidos -->
          <path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.2-2.2a2.6 2.6 0 0 0-3.7-3.7l-.9.9" />
          <path d="M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.3 9a2.6 2.6 0 0 0 3.7 3.7l.9-.9" />
        }
        @case ('unlink') {
          <!-- corrente partida: dois elos afastados e as lascas da quebra -->
          <path d="M6.6 4.6 7.9 3.3a2.4 2.4 0 0 1 3.4 3.4L10 8" />
          <path d="M9.4 11.4 8.1 12.7a2.4 2.4 0 0 1-3.4-3.4L6 8" />
          <path d="M2.2 5.6h1.6M5.6 2.2v1.6M13.8 10.4h-1.6M10.4 13.8v-1.6" />
        }
        @case ('calculator') {
          <rect x="3.2" y="1.8" width="9.6" height="12.4" rx="1.4" />
          <path d="M5.4 4.4h5.2v2.2H5.4z" />
          <path d="M5.6 9h.01M8 9h.01M10.4 9h.01M5.6 11.6h.01M8 11.6h.01M10.4 11.6h.01" stroke-width="2" />
        }
        @case ('paste') {
          <!-- prancheta com folha: usar / aplicar (copiar o valor para o lugar) -->
          <path d="M5.6 3H4.2c-.6 0-1 .4-1 1v9.4c0 .6.4 1 1 1h7.6c.6 0 1-.4 1-1V4c0-.6-.4-1-1-1h-1.4" />
          <rect x="5.6" y="1.8" width="4.8" height="2.4" rx=".6" />
          <path d="M5.6 7.6h4.8M5.6 10h4.8M5.6 12.4h3" />
        }
        @case ('undo') {
          <!-- seta curva para trás: voltar ao valor de origem (SICRO) -->
          <path d="M5.4 3.2 2.6 6l2.8 2.8" />
          <path d="M2.6 6h6.6a3.8 3.8 0 0 1 0 7.6H6" />
        }
        @case ('replace') {
          <!-- setas trocando de lugar: substituir um item por outro -->
          <path d="M2.8 5.4h10l-2.6-2.6" />
          <path d="M13.2 10.6h-10l2.6 2.6" />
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
