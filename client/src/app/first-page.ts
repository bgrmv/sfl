import type { Route, Routes } from '@angular/router';

/** The route of the first page and its parents; the guards are asked later, by the router. */
function chain(routes: Routes, parts: readonly string[]): Route[] | null {
  for (const route of routes) {
    const own = (route.path ?? '').split('/').filter(Boolean);
    if (route.path === '**') return null;
    if (!own.every((p, i) => (p.startsWith(':') ? parts[i] : p === parts[i])))
      continue;
    const rest = parts.slice(own.length);
    if (route.redirectTo !== undefined) {
      if (rest.length || typeof route.redirectTo !== 'string') continue;
      return chain(routes, route.redirectTo.split('/').filter(Boolean));
    }
    if (route.children) {
      const below = chain(route.children, rest);
      if (below) return [route, ...below];
    } else if (!rest.length) return [route];
  }
  return null;
}

/**
 * Starts to load the code of the page the browser was opened on while the session and the
 * features are still asked (S12.3). It opens nothing: the router checks the guards as before and
 * finds the file already there. A file that did not come is asked again by the router.
 */
export function preloadFirstPage(routes: Routes, path: string): void {
  const parts = path.split(/[?#]/)[0].split('/').filter(Boolean);
  for (const route of chain(routes, parts) ?? [])
    void Promise.resolve(route.loadComponent?.()).catch(() => undefined);
}
