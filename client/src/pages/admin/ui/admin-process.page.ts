import { ChangeDetectionStrategy, Component } from '@angular/core';
import { KIT } from '@shared/ui/kit';

/** DUMMY (FF_ADMIN_PROCESS): queue of old games with notes (S10.40). */
@Component({
  selector: 'sfl-admin-process-page',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="k-page k-page--admin"
      *sflFeature="'FF_ADMIN_PROCESS'"
    >
      <sfl-page-head
        title="Process games"
        lead="Turn the notes of old games into filled games. Statistics have been kept since 2011."
      >
        <button
          sflBtn
          type="button"
        >
          Process the next one
        </button>
      </sfl-page-head>
      <div class="k-grid-sm">
        <sfl-stat
          label="Processed"
          value="412"
          sub="of 790"
        />
        <sfl-stat
          label="Waiting"
          value="378"
        />
        <sfl-stat
          label="Skipped weeks"
          value="9"
        />
      </div>
      <sfl-card
        flag="FF_ADMIN_PROCESS"
        title="Saturdays by year"
      >
        <sfl-bars
          [bars]="years"
          [height]="100"
          label="Processed Saturdays by year"
        />
        <p class="k-hint">1980–2010: no statistics kept.</p>
      </sfl-card>
      <sfl-card
        flag="FF_ADMIN_PROCESS"
        title="Queue"
      >
        <ul class="k-list">
          @for (g of queue; track g.no) {
            <li>
              <span class="k-muted k-small">{{ g.date }}</span>
              <b>Saturday {{ g.no }}</b>
              <span class="k-grow k-small k-muted">{{ g.note }}</span>
              <sfl-badge [tone]="g.st === 'Waiting' ? 'outline' : 'accent'">
                {{ g.st }}
              </sfl-badge>
              <button
                sflBtn
                size="sm"
                type="button"
              >
                Process
              </button>
            </li>
          }
        </ul>
      </sfl-card>
    </div>
  `,
})
export class AdminProcessPageComponent {
  protected readonly years = [
    2011, 2013, 2015, 2017, 2019, 2021, 2023, 2025,
  ].map((y, i) => ({
    v: 20 + i * 4,
    win: y > 2018,
    label: String(y).slice(2),
  }));
  protected readonly queue = [
    {
      date: '14 Nov 2015',
      no: 46,
      note: 'Red 5 : 5 Yellow. Wolf equalised…',
      st: 'Waiting',
    },
    { date: '7 Nov 2015', no: 45, note: 'Rain, 8 players', st: 'Waiting' },
    { date: '31 Oct 2015', no: 44, note: 'Processed', st: 'Processed' },
  ];
}
