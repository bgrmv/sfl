import { inject, Service } from '@angular/core';
import { HttpService } from '@shared/api/http.service';
import { Observable } from 'rxjs';

/** One line of the log of the actions of the admins (`GET /audit`). */
export interface AuditEntry {
  id: string;
  actor: string;
  method: string;
  route: string;
  status: number;
  at: string;
}

@Service()
export class AuditService {
  private readonly http = inject(HttpService);

  latest(): Observable<AuditEntry[]> {
    return this.http.get<AuditEntry[]>('audit');
  }

  /** What one person did: the History of a profile (S10.96). */
  ofUser(id: string): Observable<AuditEntry[]> {
    return this.http.get<AuditEntry[]>('audit', { userId: id });
  }
}
