import { inject, Service } from '@angular/core';
import {
  notificationCountsSchema,
  notificationPageSchema,
  type NotificationCounts,
  type NotificationFolder,
  type NotificationPage,
  type NotificationReadAll,
} from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import type { Observable } from 'rxjs';

/** The notifications of the signed-in person (S10.159). */
@Service()
export class NotificationsService {
  private readonly http = inject(HttpService);

  /** A portion, the newest first; `before` is the `next` of the portion above. */
  list(
    folder: NotificationFolder | null,
    before: string | null = null,
  ): Observable<NotificationPage> {
    return this.http
      .get<unknown>('notifications', {
        ...(folder ? { folder } : {}),
        ...(before ? { before } : {}),
      })
      .pipe(checkedResponse(notificationPageSchema, 'GET notifications'));
  }

  counts(): Observable<NotificationCounts> {
    return this.http
      .get<unknown>('notifications/counts')
      .pipe(this.answer('GET notifications/counts'));
  }

  read(id: string): Observable<NotificationCounts> {
    return this.http
      .post<object, unknown>(`notifications/${id}/read`)
      .pipe(this.answer('POST notifications/:id/read'));
  }

  readAll(input: NotificationReadAll): Observable<NotificationCounts> {
    return this.http
      .post<NotificationReadAll, unknown>('notifications/read', input)
      .pipe(this.answer('POST notifications/read'));
  }

  private answer(source: string) {
    return checkedResponse(notificationCountsSchema, source);
  }
}
