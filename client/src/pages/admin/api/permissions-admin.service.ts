import { inject, Service } from '@angular/core';
import { permissionSchema, permissionsSchema } from '@sfl/schemas';
import type { Permission, PermissionRole } from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, Observable } from 'rxjs';

/** The thresholds of the actions (S8.28): the page Roles and permissions. */
@Service()
export class PermissionsAdminService {
  private readonly http = inject(HttpService);

  list(): Observable<Permission[]> {
    return this.http.get<unknown>('permissions').pipe(
      checkedResponse(permissionsSchema, 'GET permissions'),
      map(rows => rows as Permission[]),
    );
  }

  set(key: string, min: PermissionRole): Observable<Permission> {
    return this.http
      .patch<{ min: PermissionRole }, unknown>(`permissions/${key}`, { min })
      .pipe(
        checkedResponse(permissionSchema, 'PATCH permissions/:key'),
        map(row => row as Permission),
      );
  }
}
