import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BeachPitchComponent } from './beach-pitch';

@Component({
  imports: [BeachPitchComponent],
  template: `
    <sfl-beach-pitch />
  `,
})
class HostComponent {}

describe('sfl-beach-pitch (S10.129)', () => {
  it('draws the sea waves in the north and the dune in the south, hidden from screen readers', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const svg = el.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelectorAll('[data-sea]')).toHaveLength(3);
    expect(svg.querySelectorAll('[data-dune]')).toHaveLength(2);
  });

  it('turns over with the sea at the bottom', () => {
    const fixture = TestBed.createComponent(BeachPitchComponent);
    fixture.componentRef.setInput('seaAt', 'bottom');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.getAttribute('data-sea')).toBe('bottom');
  });
});
