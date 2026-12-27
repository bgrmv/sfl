import { inject, Service } from '@angular/core';
import { birthdaySchema, profileSchema } from '@sfl/schemas';
import type {
  Birthday,
  BirthdayInput,
  CropInput,
  Profile,
  ProfileInput,
} from '@sfl/schemas';
import { checkedResponse } from '@shared/api/checked-response';
import { HttpService } from '@shared/api/http.service';
import { map, Observable } from 'rxjs';

/** The own account of the signed-in person (S10.90). */
@Service()
export class ProfileService {
  private readonly http = inject(HttpService);

  get(): Observable<Profile> {
    return this.http.get<unknown>('me').pipe(
      checkedResponse(profileSchema, 'GET me'),
      map(profile => profile as Profile),
    );
  }

  /** The own birth date and who is told (S10.180); no other answer carries it. */
  birthday(): Observable<Birthday> {
    return this.http
      .get<unknown>('me/birthday')
      .pipe(checkedResponse(birthdaySchema, 'GET me/birthday'));
  }

  setBirthday(input: BirthdayInput): Observable<Birthday> {
    return this.http
      .put<unknown>('me/birthday', input)
      .pipe(checkedResponse(birthdaySchema, 'PUT me/birthday'));
  }

  /** The surname on the site: whole, or its first letter only (S10.168). */
  setSurnameHidden(hidden: boolean): Observable<Profile> {
    return this.http.put<unknown>('me/surname', { hidden }).pipe(
      checkedResponse(profileSchema, 'PUT me/surname'),
      map(profile => profile as Profile),
    );
  }

  /** The nickname on the site: shown, or not at all (S10.218). */
  setNicknameHidden(hidden: boolean): Observable<Profile> {
    return this.http.put<unknown>('me/nickname', { hidden }).pipe(
      checkedResponse(profileSchema, 'PUT me/nickname'),
      map(profile => profile as Profile),
    );
  }

  /** The person leaves (S8.20): the account is anonymized, every session ends. */
  leave(): Observable<unknown> {
    return this.http.delete<unknown>('me');
  }

  /** The own photo: shown before the one an admin set (S15.4). */
  setAvatar(file: File, crop: CropInput): Observable<{ avatar: string }> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('crop', JSON.stringify(crop));
    return this.http.upload('me/avatar', form);
  }

  /** The photo of the Google account becomes the own one. */
  takeGooglePhoto(): Observable<{ avatar: string }> {
    return this.http.post<object, { avatar: string }>('me/avatar/google');
  }

  removeAvatar(): Observable<{ avatar: null }> {
    return this.http.delete('me/avatar');
  }

  update(input: ProfileInput): Observable<Profile> {
    return this.http.patch<ProfileInput, unknown>('me', input).pipe(
      checkedResponse(profileSchema, 'PATCH me'),
      map(profile => profile as Profile),
    );
  }
}
