import { TestBed } from '@angular/core/testing';
import { MediaService } from '@entities/media';
import type { MediaDTO } from '@sfl/schemas';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MediaUploadComponent } from './media-upload.component';

const file = (name: string, size = 1) => {
  const f = new File(['x'], name, { type: 'image/jpeg' });
  Object.defineProperty(f, 'size', { value: size });
  return f;
};
const refused = (message: string) =>
  throwError(() => ({ status: 400, code: 'BAD_REQUEST', message }));

function setup(upload = vi.fn(), addYoutube = vi.fn()) {
  TestBed.overrideComponent(MediaUploadComponent, {
    set: {
      providers: [{ provide: MediaService, useValue: { upload, addYoutube } }],
    },
  });
  const fixture = TestBed.createComponent(MediaUploadComponent);
  fixture.componentRef.setInput('fields', { gameId: 'g1' });
  const added: Partial<MediaDTO>[] = [];
  fixture.componentInstance.added.subscribe(m => added.push(m));
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const pick = async (files: File[]) => {
    const box = el.querySelector<HTMLInputElement>('[type=file]')!;
    Object.defineProperty(box, 'files', { value: files, configurable: true });
    box.dispatchEvent(new Event('change'));
    await settle();
  };
  const rows = () =>
    [...el.querySelectorAll('li')].map(li =>
      li.textContent!.replace(/\s+/g, ' ').trim(),
    );
  return { el, fixture, added, pick, rows, settle, upload, addYoutube };
}

describe('MediaUploadComponent', () => {
  it('sends the files one by one with the same links; a bad one does not stop the rest', async () => {
    let now = 0;
    const upload = vi
      .fn()
      .mockImplementationOnce(() => (now++, of({ id: 'a' })))
      .mockReturnValueOnce(refused('The photo is damaged and cannot be read'))
      .mockReturnValueOnce(of({ id: 'c', duplicate: true }));
    const w = setup(upload);
    await w.pick([file('a.jpg'), file('b.jpg'), file('c.jpg')]);

    expect(now).toBe(1);
    expect(upload.mock.calls.every(c => c[1].gameId === 'g1')).toBe(true);
    expect(w.rows()[0]).toBe('a.jpg: added');
    expect(w.rows()[1]).toMatch(/^b\.jpg: not added — /);
    expect(w.rows()[2]).toBe('c.jpg: already in the album');
    expect(w.added.map(m => m.id)).toEqual(['a', 'c']);
    expect(w.el.textContent).toContain('3 of 3 done');
  });

  it('too large and HEIC files are refused here, with the reason; the failed go again', async () => {
    const w = setup(vi.fn(() => of({ id: 'x' })));
    await w.pick([file('big.jpg', 21 * 1024 * 1024), file('IMG_1.HEIC')]);
    expect(w.upload).not.toHaveBeenCalled();
    expect(w.rows()).toEqual([
      'big.jpg: not added — over 20 MB',
      'IMG_1.HEIC: not added — HEIC of an iPhone cannot be read: save it as JPEG',
    ]);
    expect(w.el.textContent).toContain('Try the failed ones again');
  });

  it('a video is sent only with an address of YouTube, a refusal is told', async () => {
    const w = setup(vi.fn(), vi.fn().mockReturnValueOnce(refused('No video')));
    const box = w.el.querySelector<HTMLInputElement>('[type=url]')!;
    const button = () =>
      w.el.querySelector<HTMLButtonElement>('[type=submit]')!;
    const write = (value: string) => {
      box.value = value;
      box.dispatchEvent(new Event('input'));
      w.fixture.detectChanges();
    };
    write('https://vimeo.com/1');
    expect(button().disabled).toBe(true);
    write('https://youtu.be/dQw4w9WgXcQ');
    button().click();
    await w.settle();
    expect(w.addYoutube).toHaveBeenCalledWith({
      gameId: 'g1',
      url: 'https://youtu.be/dQw4w9WgXcQ',
    });
    expect(w.el.querySelector('[role=alert]')).not.toBeNull();
    expect(box.value).toContain('youtu.be');
  });
});
