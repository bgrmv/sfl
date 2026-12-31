import { inject } from '@angular/core';
import { MediaService } from '@entities/media';
import { apiErrorMessage } from '@shared/api/api-error-message';
import { toResult } from '@shared/api/to-result';

/** Saves the uploaded file as it was: only for who keeps the photos (S15.14). */
export function injectSaveOriginal() {
  const media = inject(MediaService);
  return (id: string, fail: (why: string) => void) =>
    media
      .original(id)
      .pipe(toResult())
      .subscribe(result => {
        if (!result.ok) return fail(apiErrorMessage(result.error));
        const link = document.createElement('a');
        link.href = URL.createObjectURL(result.value);
        const type = result.value.type.split('/')[1];
        link.download = `sfl-${id}.${type === 'jpeg' ? 'jpg' : type}`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      });
}
