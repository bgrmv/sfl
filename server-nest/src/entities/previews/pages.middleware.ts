import type { NextFunction, Request, Response } from 'express';

import type { PreviewsService } from './previews.service';

/**
 * The pages of the site with their own head, before the static files of the build (S10.78).
 * What it cannot answer goes on: a file, the API, a site without a build. A failure never closes
 * the site: the static page is served as before.
 */
export const pages =
  (previews: PreviewsService) =>
  async (req: Request, res: Response, next: NextFunction) => {
    const { path } = req;
    if (
      (req.method !== 'GET' && req.method !== 'HEAD') ||
      path === '/rest' ||
      path.startsWith('/rest/')
    )
      return next();
    try {
      if (path === '/robots.txt')
        return void res.type('text/plain').send(previews.robots());
      if (path === '/sitemap.xml')
        return void res.type('application/xml').send(await previews.sitemap());
      if (/\.\w+$/.test(path)) return next();

      const [, query = ''] = req.originalUrl.split(/\?(.*)/s);
      const answer = await previews.answer(path, query);
      if (!answer) return next();
      if (answer.status === 301) return void res.redirect(301, answer.location);
      res
        .status(answer.status)
        .set('Cache-Control', 'no-cache')
        .type('html')
        .send(answer.html);
    } catch (error) {
      if (res.headersSent) return next(error);
      next();
    }
  };
