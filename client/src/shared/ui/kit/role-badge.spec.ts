import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AvatarComponent } from './primitives';
import { RoleBadgeComponent } from './role-badge';

function badge(roles: string[]) {
  const fixture = TestBed.createComponent(RoleBadgeComponent);
  fixture.componentRef.setInput('roles', roles);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('sfl-role-badge', () => {
  it('names the highest role: one person has one level (ADR 0030)', () => {
    expect(badge(['USER', 'ADMIN']).textContent?.trim()).toBe('Admin');
    expect(badge(['MODERATOR', 'EDITOR']).textContent?.trim()).toBe('Editor');
    expect(badge(['MODERATOR']).textContent?.trim()).toBe('Moderator');
    expect(badge(['USER']).textContent?.trim()).toBe('User');
  });

  it('the admin is in the accent, an editor filled, a moderator outlined, a user quiet', () => {
    const tone = (roles: string[]) =>
      badge(roles).querySelector('sfl-badge')?.className ?? '';
    expect(tone(['ADMIN'])).toContain('accent');
    expect(tone(['EDITOR'])).toContain('default');
    expect(tone(['MODERATOR'])).toContain('outline');
    expect(tone(['USER'])).toContain('muted');
  });

  it('shows nothing for a person without a role', () => {
    expect(badge([]).querySelector('sfl-badge')).toBeNull();
    expect(badge(['QA']).querySelector('sfl-badge')).toBeNull();
  });
});

describe('sfl-avatar with a photo', () => {
  const avatar = (src: string | null) => {
    const fixture = TestBed.createComponent(AvatarComponent);
    fixture.componentRef.setInput('text', 'IP');
    fixture.componentRef.setInput('src', src);
    fixture.detectChanges();
    return fixture;
  };

  it('shows the photo without sending the address of the page to Google', () => {
    const img = (
      avatar('https://lh3.googleusercontent.com/a/x')
        .nativeElement as HTMLElement
    ).querySelector('img');
    expect(img?.getAttribute('src')).toBe(
      'https://lh3.googleusercontent.com/a/x',
    );
    expect(img?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(img?.getAttribute('alt')).toBe('');
  });

  it('falls back to the initials without a photo or when it does not load', () => {
    expect(
      (avatar(null).nativeElement as HTMLElement).textContent?.trim(),
    ).toBe('IP');

    const fixture = avatar('https://broken.test/x.png');
    const el = fixture.nativeElement as HTMLElement;
    el.querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent?.trim()).toBe('IP');
  });
});
