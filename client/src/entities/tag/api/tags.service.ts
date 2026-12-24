import { inject, Service } from '@angular/core';
import { tagPageSchema, tagSchema, tagsSchema } from '@sfl/schemas';
import type { TagDTO, TagInput, TagPageDTO, TagPatch } from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, Observable } from 'rxjs';

/** What carries tags; the word of the route. */
export type Tagged = 'games' | 'players' | 'media';

/** The tags of the league (S14.2, ADR 0033). */
@Service()
export class TagsService {
  private readonly http = inject(HttpService);

  /** The tags of what is published; every tag for who keeps them. */
  list(): Observable<TagDTO[]> {
    return this.http.get<unknown>('tags').pipe(
      checkedResponse(tagsSchema, 'GET tags'),
      map(list => list as TagDTO[]),
    );
  }

  page(slug: string): Observable<TagPageDTO> {
    return this.http.get<unknown>(`tags/${encodeURIComponent(slug)}`).pipe(
      checkedResponse(tagPageSchema, 'GET tags/:slug'),
      map(page => page as TagPageDTO),
    );
  }

  /** The whole list of the tags of a record; a new name makes a tag. */
  put(kind: Tagged, id: string, labels: string[]): Observable<TagDTO[]> {
    return this.http.put<unknown>(`${kind}/${id}/tags`, { labels }).pipe(
      checkedResponse(tagsSchema, `PUT ${kind}/:id/tags`),
      map(list => list as TagDTO[]),
    );
  }

  create(input: TagInput): Observable<TagDTO> {
    return this.http
      .post<TagInput, unknown>('tags', input)
      .pipe(this.one('POST tags'));
  }

  update(id: string, patch: TagPatch): Observable<TagDTO> {
    return this.http
      .patch<TagPatch, unknown>(`tags/${id}`, patch)
      .pipe(this.one('PATCH tags/:id'));
  }

  merge(id: string, into: string): Observable<TagDTO> {
    return this.http
      .post<{ into: string }, unknown>(`tags/${id}/merge`, { into })
      .pipe(this.one('POST tags/:id/merge'));
  }

  delete(id: string): Observable<null> {
    return this.http.delete<null>(`tags/${id}`);
  }

  private one(source: string) {
    return (answer: Observable<unknown>) =>
      answer.pipe(
        checkedResponse(tagSchema, source),
        map(tag => tag as TagDTO),
      );
  }
}
