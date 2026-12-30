import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { BROWSER_STORAGE } from '@shared/config/browser-storage';
import { LEAGUE_CONTACTS } from '@shared/config/league-contacts';
import { KIT } from '@shared/ui/kit';

const PLACES = {
  cookie: 'cookie',
  localStorage: 'memory of the browser',
  sessionStorage: 'memory of the tab',
} as const;

/** What the site keeps in the browser, by who gets it. */
const STORED = [
  { who: 'everyone', title: 'For every visitor' },
  { who: 'signing in', title: 'Only if you sign in' },
  { who: 'staff', title: 'Only for the staff of the league' },
].map(({ who, title }) => ({
  title,
  items: BROWSER_STORAGE.filter(i => i.who === who),
}));

/**
 * What the site stores about people and how to leave (S8.4, docs/privacy.md).
 * The address to write to is the one of the footer: `shared/config/league-contacts.ts`.
 */
@Component({
  selector: 'sfl-privacy-page',
  imports: [...KIT],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    h3 {
      margin: 16px 0 4px;
      font: 700 var(--sfl-fs-h3) var(--sfl-font-body);
      text-transform: none;
    }
    li > .k-small {
      display: block;
    }
    code {
      overflow-wrap: anywhere;
    }
  `,
  template: `
    <div class="k-page">
      <sfl-page-head
        title="Privacy"
        lead="What the league site keeps about people, why, and how to take your data away."
      />
      <sfl-card title="What we keep">
        <div class="k-prose">
          <ul>
            <li>
              <b>Games and results.</b>
              Name, surname, nickname, shirt number, position and the statistics
              of every game. This is the history of the league; everyone can see
              it.
            </li>
            <li>
              <b>Account.</b>
              Everyone sees your name, your surname, your nickname and your
              picture; without a picture, the first letters of the name and the
              surname. You can hide the surname, the nickname or both at any
              time in your profile, or ask the league administrator to do it;
              nobody asks why. Of a hidden surname everyone sees only the first
              letter, and a nickname that is your surname is not shown either. A
              hidden nickname is not shown at all. The league staff still sees
              both in the admin area. The Google address you sign in with is
              seen only by the league administrator and is not sent to other
              visitors. Your birth date is seen by you and by the staff who keep
              the list of players. On the home page the site tells everyone the
              day and the month a few months ahead, never the year. To stop it,
              remove the date in your profile or ask the league administrator to
              do it; nobody asks why. A country can be stored; nobody sees it.
              The league keeps no passwords: you sign in with Google, and of
              your Google account only its address and its id are stored. How
              the pages open for you (the preferences of your profile) is kept
              with the account and seen by you alone.
            </li>
            <li
              data-visits
              *sflFeature="'FF_PUBLIC_SHELL_VISITS'"
            >
              <b>Visits.</b>
              The site counts how many times each section was opened in a day
              (the captains, the statistics, a player's page) and how long it
              was looked at. Only these sums are stored, for two years: not who
              it was, not which player or game was opened, no network address.
              Nothing is written into your browser for it and no other company
              takes part. If you sign in, the day of your last visit is kept
              with your account, without the hour, to count how many people are
              active; no page shows it, and it is erased with the account. The
              league needs this to know which sections are worth the work. If
              your browser asks sites not to track you (Global Privacy Control
              or Do Not Track), the sections you open are not counted.
            </li>
            <li>
              <b>Request for access.</b>
              If you ask for access on the sign-in page, your name, nickname and
              Google address are seen only by the league administrator. The
              request is deleted when the administrator decides, and in any case
              after 30 days.
            </li>
            <li>
              <b>Registration.</b>
              If you create an account yourself with Google, the site keeps the
              name and surname you type, your Google address and account id,
              that you registered yourself and when you agreed to this policy.
              Until you fill the form, what Google said waits for at most 15
              minutes and is then deleted.
            </li>
            <li>
              <b>Comments.</b>
              A comment on a game is written from your account. Visitors see it
              with your name and surname (or its first letter, if you hid it)
              after a moderator approves it. If the account is deleted, the
              comment stays with the name "Former user".
            </li>
            <li>
              <b>Sign-in.</b>
              Signing in takes you to the page of Google and back; Google sees
              that you sign in to this site. What it leaves in your browser is
              listed below.
            </li>
            <li>
              <b>Photos.</b>
              Pictures and videos of games and players with a caption, added by
              the staff of the league. The site shows smaller copies without the
              data of the camera: no place, no device. The original photo stays
              on the server and is not given to visitors. A video comes to the
              site without that data, and your browser loads it only when you
              press play. If you are on a photo and do not want it, ask: the
              mark or the photo is taken off. Your own picture can be set and
              removed in your profile.
            </li>
            <li>
              <b>Pictures from other sites.</b>
              The picture of a player who signs in with Google may come from
              Google. Your browser then asks Google for it, and Google sees your
              network address, as with any picture on the web.
            </li>
            <li>
              <b>Videos of YouTube.</b>
              The picture of a video is served by this site. Only when you press
              play does your browser open the player of YouTube, and Google then
              sees your visit.
            </li>
          </ul>
        </div>
      </sfl-card>
      <sfl-card title="What stays in your browser">
        <div class="k-prose">
          <p>
            Only what the site needs to work and the choices you made. All of it
            belongs to this site: there is no advertising and nothing that
            follows you, and the fonts are served from here. That is why the
            site does not ask for consent with a banner.
          </p>
          @for (group of stored; track group.title) {
            <h3>{{ group.title }}</h3>
            <ul>
              @for (item of group.items; track item.key) {
                <li data-stored>
                  {{ item.what }}
                  <span class="k-muted k-small">
                    Kept {{ item.until }}. Name:
                    <code>{{ item.key }}</code>
                    ({{ places[item.place] }}).
                  </span>
                </li>
              }
            </ul>
          }
          <p>
            You can erase all this in the settings of your browser at any time.
            Nothing breaks: you sign in again, and the site forgets your
            choices.
          </p>
        </div>
      </sfl-card>
      <sfl-card title="Leaving or correcting">
        <div class="k-prose">
          <p>
            You can correct your name in your profile and delete your account
            there yourself: the name, the address and the Google account are
            erased at once. Or ask the league administrator to show, correct or
            remove your data. On a request to leave, your nickname becomes
            “Former player”, your name, surname, picture, birth date, country,
            email and the link to your Google account are erased, you cannot
            sign in any more, and photos stop pointing at you. The games you
            played and their numbers stay, because other players' results depend
            on them. A photo can be deleted at once.
          </p>
          @if (email; as line) {
            <p data-contact>
              Where to write:
              @if (line.href) {
                <a [href]="line.href">{{ line.text }}</a>
              } @else {
                {{ line.text }}
              }
            </p>
          }
        </div>
      </sfl-card>
    </div>
  `,
})
export class PrivacyPageComponent {
  protected readonly stored = STORED;
  protected readonly places = PLACES;
  protected readonly email = inject(LEAGUE_CONTACTS).email;
}
