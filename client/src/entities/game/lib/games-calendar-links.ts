import { environment } from '../../../environments/environment';

/** The addresses of the games for a calendar (S10.185); the server answers them without a sign-in. */
export function gamesCalendarLinks(base = document.baseURI) {
  const at = (file: string) =>
    new URL(`${environment.apiUrl}/games/${file}`, base).href;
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
