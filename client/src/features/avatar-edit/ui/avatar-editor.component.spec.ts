import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AvatarEditorComponent,
  type NewAvatar,
} from './avatar-editor.component';

function setup() {
  const fixture = TestBed.createComponent(AvatarEditorComponent);
  fixture.componentRef.setInput('text', 'FA');
  const saved: NewAvatar[] = [];
  fixture.componentInstance.saved.subscribe(a => saved.push(a));
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const pick = (file: File) => {
    const box = el.querySelector<HTMLInputElement>('[type=file]')!;
    Object.defineProperty(box, 'files', { value: [file], configurable: true });
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const load = (naturalWidth: number, naturalHeight: number) => {
    const img = el.querySelector('.box img')!;
    Object.defineProperties(img, {
      naturalWidth: { value: naturalWidth },
      naturalHeight: { value: naturalHeight },
    });
    img.dispatchEvent(new Event('load'));
    fixture.detectChanges();
  };
  const button = (text: string) =>
    [...el.querySelectorAll('button')].find(
      b => b.textContent?.trim() === text,
    );
  return { el, fixture, saved, pick, load, button };
}

describe('AvatarEditorComponent', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
  });

  it('gives the file with the square chosen by the sliders', () => {
    const w = setup();
    const file = new File(['x'], 'a.jpg');
    w.pick(file);
    expect(w.button('Save the photo')!.disabled).toBe(true);
    w.load(400, 200);

    const zoom = w.el.querySelector<HTMLInputElement>('[type=range]')!;
    zoom.value = '2';
    zoom.dispatchEvent(new Event('input'));
    w.button('Save the photo')!.click();

    expect(w.saved).toEqual([{ file, crop: { x: 0.375, y: 0.25, size: 0.5 } }]);
  });

  it('a file that is not a photo and a too large one are told, nothing is offered to save', () => {
    const w = setup();
    w.pick(new File(['x'], 'a.heic'));
    w.el.querySelector('.box img')!.dispatchEvent(new Event('error'));
    w.fixture.detectChanges();
    expect(w.el.querySelector('[role=alert]')?.textContent).toContain('HEIC');

    const big = new File(['x'], 'big.jpg');
    Object.defineProperty(big, 'size', { value: 21 * 1024 * 1024 });
    w.pick(big);
    expect(w.el.querySelector('[role=alert]')?.textContent).toContain('20 MB');
    expect(w.button('Save the photo')).toBeUndefined();
  });

  it('cancel goes back to the photo there was and frees the memory', () => {
    const w = setup();
    w.pick(new File(['x'], 'a.jpg'));
    w.button('Cancel')!.click();
    w.fixture.detectChanges();
    expect(w.el.querySelector('sfl-avatar')).not.toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });
});
