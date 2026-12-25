import { AVATAR_SIZES } from '@sfl/schemas';
import { environment } from '../../../environments/environment';

const STORED = /^avatars\/[0-9a-f-]{36}$/;

/**
 * The address of a picture of a person (S15.4). A photo kept by the league is `avatars/<key>` in four
 * squares, the browser takes the one that fits; any other value is an address of another site and
 * is shown only when it is `https://` (S8.6).
 */
export function pictureSource(
  value: string | null,
  size: number,
): { src: string; srcset: string | null } | null {
  if (!value) return null;
  if (!STORED.test(value)) {
    const outside = URL.canParse(value) && new URL(value).protocol === 'https:';
    return outside ? { src: value, srcset: null } : null;
  }
  const at = (side: number) => `${environment.apiUrl}/${value}/${side}`;
  return {
    src: at(AVATAR_SIZES.find(side => side >= size) ?? 512),
    srcset: AVATAR_SIZES.map(side => `${at(side)} ${side}w`).join(', '),
  };
}
