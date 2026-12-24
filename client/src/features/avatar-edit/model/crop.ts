import type { CropInput } from '@sfl/schemas';

/** How the square is chosen: the zoom from 1, and where its middle is, in shares of the free way. */
export interface CropChoice {
  zoom: number;
  /** 0: the left edge, 1: the right one. */
  x: number;
  /** 0: the top, 1: the bottom. */
  y: number;
}
export const MIDDLE: CropChoice = { zoom: 1, x: 0.5, y: 0.5 };
export const ZOOM_MAX = 5;

const inside = (value: number, max = 1) => Math.min(max, Math.max(0, value));

/** The square as the server wants it: the corner in shares of the sides, the size of the short one. */
export function cropOf(
  { zoom, x, y }: CropChoice,
  width: number,
  height: number,
): CropInput {
  const side = Math.min(width, height) / zoom;
  return {
    x: inside((x * (width - side)) / width),
    y: inside((y * (height - side)) / height),
    size: 1 / zoom,
  };
}

/** The photo inside a box of `box` pixels, so that the box shows exactly the chosen square. */
export function placeOf(
  choice: CropChoice,
  width: number,
  height: number,
  box: number,
) {
  const crop = cropOf(choice, width, height);
  const scale = box / (Math.min(width, height) * crop.size);
  return {
    width: width * scale,
    height: height * scale,
    left: -crop.x * width * scale,
    top: -crop.y * height * scale,
  };
}

/** The photo follows the finger: `dx`, `dy` are in pixels of the box. */
export function dragged(
  choice: CropChoice,
  width: number,
  height: number,
  box: number,
  dx: number,
  dy: number,
): CropChoice {
  const place = placeOf(choice, width, height, box);
  const move = (at: number, way: number, by: number) =>
    way > 0 ? inside(at - by / way) : at;
  return {
    ...choice,
    x: move(choice.x, place.width - box, dx),
    y: move(choice.y, place.height - box, dy),
  };
}
