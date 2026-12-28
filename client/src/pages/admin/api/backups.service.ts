import { inject, Service } from '@angular/core';
import type { BackupStatus } from '@sfl/schemas';
import { HttpService } from '@shared/api/http.service';
import { Observable } from 'rxjs';

/** The dumps of the database on the server (S6.12). */
@Service()
export class BackupsService {
  private readonly http = inject(HttpService);

  status(): Observable<BackupStatus> {
    return this.http.get<BackupStatus>('backups');
  }

  create(): Observable<null> {
    return this.http.post<null>('backups');
  }

  download(name: string): Observable<Blob> {
    return this.http.download(`backups/${encodeURIComponent(name)}/file`);
  }
}
