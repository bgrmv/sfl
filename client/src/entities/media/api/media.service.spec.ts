import { HttpEventType, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { MediaService } from './media.service';

const PHOTO = {
  id: 'n',
  kind: 'photo',
  source: 'upload',
  status: 'published',
  caption: '',
  season: null,
  takenAt: null,
  gameId: null,
  playerIds: [],
  tagIds: [],
  variants: [],
  videoId: null,
  createdAt: null,
};

function setup() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return {
    service: TestBed.inject(MediaService),
    http: TestBed.inject(HttpTestingController),
  };
}

describe('MediaService', () => {
  it('asks for the photos of a game and gives the list', () => {
    const { service, http } = setup();
    let list: unknown;
    service
      .find({ gameId: 'g1', playerIds: ['p1', 'p2'], tagIds: [] })
      .subscribe(value => (list = value));

    const req = http.expectOne(r => r.url.endsWith('/media'));
    expect(req.request.params.get('gameId')).toBe('g1');
    expect(req.request.params.get('playerIds')).toBe('p1,p2');
    expect(req.request.params.has('tagIds')).toBe(false);
    req.flush({
      ok: true,
      data: [PHOTO],
    });
    expect(list).toEqual([PHOTO]);
  });

  it('uploads the file with the fields, and leaves out the empty ones', () => {
    const { service, http } = setup();
    const file = new File([new Uint8Array([1, 2, 3])], 'p.png', {
      type: 'image/png',
    });
    service
      .upload(file, { caption: 'Final', gameId: '', playerIds: ['p1', 'p2'] })
      .subscribe();

    const req = http.expectOne(r => r.url.endsWith('/media'));
    const form = req.request.body as FormData;
    expect(req.request.method).toBe('POST');
    expect(form.get('caption')).toBe('Final');
    expect(form.get('playerIds')).toBe('p1,p2');
    expect(form.has('gameId')).toBe(false);
    expect((form.get('file') as File).name).toBe('p.png');
    req.flush({ ok: true, data: PHOTO });
  });

  it('sends a video with its picture and tells how much is sent (S15.20)', () => {
    const { service, http } = setup();
    const sent: number[] = [];
    let added: unknown;
    service
      .uploadVideo(
        new File(['v'], 'goal.mp4'),
        {
          cover: new File(['p'], 'goal.jpg'),
          motion: new File(['m'], 'goal.webp'),
        },
        { gameId: 'g1' },
        share => sent.push(share),
      )
      .subscribe(value => (added = value));
    const req = http.expectOne(r => r.url.endsWith('/media/video'));
    const form = req.request.body as FormData;
    expect((form.get('cover') as File).name).toBe('goal.jpg');
    expect((form.get('motion') as File).name).toBe('goal.webp');
    expect(form.get('gameId')).toBe('g1');
    req.event({ type: HttpEventType.UploadProgress, loaded: 1, total: 4 });
    req.flush({ ok: true, data: PHOTO });
    expect(sent).toEqual([0.25]);
    expect(added).toEqual(PHOTO);
  });

  it('takes the original as a file', () => {
    const { service, http } = setup();
    let got: Blob | undefined;
    service.original('m1').subscribe(b => (got = b));
    const request = http.expectOne(r => r.url.endsWith('/media/m1/original'));
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['x']));
    expect(got?.size).toBe(1);
  });

  it('changes and deletes a photo by its id', () => {
    const { service, http } = setup();
    service.update('n', { caption: 'New' }).subscribe();
    const patch = http.expectOne(r => r.url.endsWith('/media/n'));
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ caption: 'New' });
    patch.flush({ ok: true, data: PHOTO });

    service.delete('n').subscribe();
    const del = http.expectOne(r => r.url.endsWith('/media/n'));
    expect(del.request.method).toBe('DELETE');
    del.flush({ ok: true, data: null });
  });
});
