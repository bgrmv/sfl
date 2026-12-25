/** Points are sums of halves and quotients: a difference below this is the noise of the sum. */
const NOISE = 1e-9;

/**
 * The places by points (GLOSSARY: «Место»), for points sorted from the most to the least: equal
 * points share a place, the next place counts everybody above: 1, 2, 2, 4.
 */
export function sharedPlaces(points: readonly number[]): number[] {
  const places: number[] = [];
  points.forEach((value, i) => {
    const tied = i > 0 && Math.abs(points[i - 1] - value) < NOISE;
    places.push(tied ? places[i - 1] : i + 1);
  });
  return places;
}
