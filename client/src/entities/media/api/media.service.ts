import { inject, Service } from '@angular/core';
import {
  mediaAlbumsSchema,
  mediaCoversSchema,
  mediaFoldersSchema,
  mediasSchema,
  mediaSchema,
  mediaSummarySchema,
} from '@sfl/schemas';
import type {
  GameCover,
  MediaAlbums,
  MediaBulkInput,
  MediaDTO,
  MediaFolders,
  MediaInput,
  MediaOrderInput,
  MediaPatch,
  MediaSummary,
  YoutubeInput,
} from '@sfl/schemas';
import { HttpService } from '@shared/api/http.service';
import { checkedResponse } from '@shared/api/checked-response';
import { map, Observable } from 'rxjs';

export type MediaFilter = {
  id?: string;
  gameId?: string;
  /** The number of a game: of `season`, or of any season (S15.26). */
  gameNumber?: number;
  /** Photos without a game; `false`: only those of games. */
  noGame?: boolean;
  season?: number | 'unknown';
  playerIds?: readonly string[];
  tagIds?: readonly string[];
  /** Every one of the players and tags (as when left out), or any of them. */
  match?: 'all' | 'any';
  kind?: 'photo' | 'video';
  sort?: 'new' | 'old';
  /** Hidden ones and those of drafts too: only for who keeps the photos. */
  all?: boolean;
  status?: 'published' | 'hidden';
  untagged?: boolean;
  /** Days, both included: of the game, without a game of the photo (S15.32). */
  from?: string;
  to?: string;
  /** The day it was taken is not known. */
  undated?: boolean;
  /** A page: 60 by default on the server. */
  limit?: number;
  offset?: number;
};

/** `limit` and `offset` count albums. */
export type MediaAlbumsFilter = Omit<MediaFilter, 'id' | 'all' | 'sort'> & {
  sort?: 'new' | 'old' | 'added';
};

/** What is empty is not asked for; a list goes by commas. */
const paramsOf = (filter: object) =>
  Object.fromEntries(
    Object.entries(filter)
      .map(([key, value]) => [
        key,
        Array.isArray(value) ? value.join(',') : value,
      ])
      .filter(([, value]) => value !== undefined && value !== ''),
  );

@Service()
export class MediaService {
  private readonly http = inject(HttpService);

  find(filter: MediaFilter = {}): Observable<MediaDTO[]> {
    return this.http.get<unknown>('media', paramsOf(filter)).pipe(
      checkedResponse(mediasSchema, 'GET media'),
      map(list => list as MediaDTO[]),
    );
  }

  /** The archive by games and days, for who keeps it (S15.32). */
  albums(filter: MediaAlbumsFilter = {}): Observable<MediaAlbums> {
    return this.http
      .get<unknown>('media/albums', paramsOf(filter))
      .pipe(
        checkedResponse(mediaAlbumsSchema, 'GET media/albums'),
      ) as Observable<MediaAlbums>;
  }

  /** The preview of each of the games; a game without photos is not in the answer (S15.21). */
  covers(gameIds: readonly string[], drafts = false): Observable<GameCover[]> {
    return this.http
      .get<unknown>('media/covers', {
        gameIds: gameIds.join(','),
        ...(drafts && { drafts: '1' }),
      })
      .pipe(
        checkedResponse(mediaCoversSchema, 'GET media/covers'),
        map(list => list as GameCover[]),
      );
  }

  folders(): Observable<MediaFolders> {
    return this.http
      .get<unknown>('media/folders')
      .pipe(
        checkedResponse(mediaFoldersSchema, 'GET media/folders'),
      ) as Observable<MediaFolders>;
  }

  summary(): Observable<MediaSummary> {
    return this.http
      .get<unknown>('media/summary')
      .pipe(
        checkedResponse(mediaSummarySchema, 'GET media/summary'),
      ) as Observable<MediaSummary>;
  }

  /** What is empty stays out of the form: the photo has no such link. */
  upload(file: File, fields: MediaInput = {}): Observable<MediaDTO> {
    return this.http
      .upload<unknown>('media', formOf(file, fields))
      .pipe(this.one('POST media'));
  }

  /** A video compressed at home with its picture and moving preview (S15.20); `progress` tells the sent share, 0..1. */
  uploadVideo(
    file: File,
    { cover, motion }: { cover: File | null; motion: File | null },
    fields: MediaInput = {},
    progress: (share: number) => void = () => undefined,
  ): Observable<MediaDTO> {
    const form = formOf(file, fields);
    if (cover) form.append('cover', cover, cover.name);
    if (motion) form.append('motion', motion, motion.name);
    return this.http
      .uploadWithProgress<unknown>('media/video', form, progress)
      .pipe(this.one('POST media/video'));
  }

  /** The moving preview of a video that came without one (S15.28). */
  addMotion(id: string, motion: Blob): Observable<MediaDTO> {
    const form = new FormData();
    form.append('motion', motion, 'preview.webp');
    return this.http
      .upload<unknown>(`media/${id}/motion`, form)
      .pipe(this.one('POST media/:id/motion'));
  }

  addYoutube(input: YoutubeInput): Observable<MediaDTO> {
    return this.http
      .post<YoutubeInput, unknown>('media/youtube', input)
      .pipe(this.one('POST media/youtube'));
  }

  update(id: string, input: MediaPatch): Observable<MediaDTO> {
    return this.http
      .patch<MediaPatch, unknown>(`media/${id}`, input)
      .pipe(this.one('PATCH media/:id'));
  }

  bulk(input: MediaBulkInput): Observable<MediaDTO[]> {
    return this.http.patch<MediaBulkInput, unknown>('media/bulk', input).pipe(
      checkedResponse(mediasSchema, 'PATCH media/bulk'),
      map(list => list as MediaDTO[]),
    );
  }

  /** The whole album of a game in a new order (S15.24); a 409 when somebody changed it meanwhile. */
  order(input: MediaOrderInput): Observable<MediaDTO[]> {
    return this.http.put<unknown>('media/order', input).pipe(
      checkedResponse(mediasSchema, 'PUT media/order'),
      map(list => list as MediaDTO[]),
    );
  }

  /** The uploaded file byte for byte: only for who keeps the photos (S15.14). */
  original(id: string): Observable<Blob> {
    return this.http.download(`media/${id}/original`);
  }

  delete(id: string): Observable<null> {
    return this.http.delete<null>(`media/${id}`);
  }

  private one(source: string) {
    return (answer: Observable<unknown>) =>
      answer.pipe(
        checkedResponse(mediaSchema, source),
        map(photo => photo as MediaDTO),
      );
  }
}

function formOf(file: File, fields: MediaInput) {
  const form = new FormData();
  form.append('file', file, file.name);
  for (const [key, value] of Object.entries(fields)) {
    const text = Array.isArray(value) ? value.join(',') : value;
    if (text) form.append(key, String(text));
  }
  return form;
}
