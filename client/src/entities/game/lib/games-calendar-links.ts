import { language } from '@shared/i18n';
import { environment } from '../../../environments/environment';

/**
 * The addresses of the games for a calendar (S10.185); the server answers them without a sign-in.
 * The language of the page goes into the link (S10.206); English has none, as the links given before.
 */
export function gamesCalendarLinks(base = document.baseURI) {
  const now = language();
  const query = now === 'en' ? '' : `?lang=${now}`;
  const at = (file: string) =>
    new URL(`${environment.apiUrl}/games/${file}${query}`, base).href;
  const feed = at('calendar.ics');
  // `webcal:` opens the calendar app of the device, and Google takes a subscription only so
  const webcal = feed.replace(/^https?:/, 'webcal:');
  return {
    feed,
    webcal,
    google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    next: at('next.ics'),
  };
}
