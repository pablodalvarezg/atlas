/*
 * Upstream sends 168 hourly prices, more than one per pixel of a 120 px line.
 * At 250 rows those paths were 529 KB, repeated in every copy of the page that
 * ISR writes. Each bucket keeps its lowest and highest price, so the line gets
 * lighter without losing a spike: plain every-nth sampling dropped them.
 */
const BUCKETS = 15;

/** The two ends plus two per bucket. */
const MAX_POINTS = BUCKETS * 2 + 2;

/** Indexes of the prices worth drawing, in order. */
function pointsToDraw(prices: readonly number[]): number[] {
  const indexes = prices.map((_, index) => index);
  if (prices.length <= MAX_POINTS) return indexes;

  const last = prices.length - 1;
  const size = (last - 1) / BUCKETS;
  const kept = new Set([0, last]);

  for (let bucket = 0; bucket < BUCKETS; bucket++) {
    const slice = indexes
      .slice(1 + Math.round(bucket * size), 1 + Math.round((bucket + 1) * size))
      .sort((a, b) => (prices[a] ?? 0) - (prices[b] ?? 0));

    kept.add(slice[0] ?? 0);
    kept.add(slice.at(-1) ?? last);
  }

  return [...kept].sort((a, b) => a - b);
}

/** One decimal is a tenth of a pixel. `Number` drops the trailing zero. */
const round = (value: number) => Number(value.toFixed(1));

/**
 * Turns a price series into the `d` attribute of an SVG `<path>`.
 *
 * This is a polyline, not a chart: no axes, no legend, no interaction. That is
 * the whole reason it belongs here instead of in a charting library — it is a
 * pure function over numbers, so it renders on the server, ships no JavaScript,
 * and can be asserted in a unit test.
 *
 * Returns null when there is nothing to draw, so the caller renders no element
 * at all rather than an empty one.
 */
export function sparklinePath(
  prices: readonly number[],
  width: number,
  height: number,
): string | null {
  if (prices.length < 2) return null;

  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min;
  const stepX = width / (prices.length - 1);

  return pointsToDraw(prices)
    .map((index) => {
      const price = prices[index] ?? min;
      const x = index * stepX;
      // SVG's y axis grows downward, so the highest price gets the smallest y.
      // A flat series has nothing to scale against: draw it down the middle
      // rather than dividing by zero or pinning it to the floor.
      const y =
        span === 0 ? height / 2 : height - ((price - min) / span) * height;

      return `${index === 0 ? "M" : "L"}${round(x)},${round(y)}`;
    })
    .join(" ");
}
