import { z } from "zod";

/*
 * The schema and its parser, with no environment read of their own. This module
 * is pure so tests can exercise it without the ambient shell environment
 * deciding whether the suite loads, and so `env.ts` stays the one place that
 * touches `process.env`.
 */

/** `.env.example` ships blank values, so unset and empty mean the same thing. */
const blankAsUnset = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema);

const envSchema = z.object({
  // Trimmed before the length check: a padded key passes `min(1)` intact and
  // then 401s on every upstream call, which reads like an outage, not a typo.
  // TODO(pablo): make this required once the key is wired into catalog/data.
  COINGECKO_API_KEY: blankAsUnset(z.string().trim().min(1).optional()),

  // Canonical origin. Needed for canonical URLs, sitemap and Open Graph.
  NEXT_PUBLIC_SITE_URL: blankAsUnset(z.url().default("http://localhost:3000")),

  /*
   * The three knobs that spend the CoinGecko Demo quota (10,000 credits/month).
   *
   * How many tokens the catalogue lists. A call to /coins/markets costs one
   * credit whether it returns 10 coins or 250, so this number does not change
   * what the listing costs — only build time and payload weight. 250 is the
   * endpoint's documented maximum.
   */
  ATLAS_TOKEN_COUNT: blankAsUnset(
    z.coerce.number().int().min(1).max(250).default(10),
  ),

  /*
   * How many token pages `next build` prerenders, which is a different question
   * with a different price: each prerendered page makes two per-token calls,
   * `/coins/{id}/tickers` and `/coins/{id}/market_chart`, so this number *is*
   * most of the build's credit cost.
   *
   * The pages left out still work — `dynamicParams` generates them on the first
   * request and caches the result, trading a cold first visit for a cheaper
   * build. At 0 a build costs only the four fixed calls: the listing, the two
   * presets and the exchange rates.
   */
  ATLAS_PRERENDERED_TOKEN_COUNT: blankAsUnset(
    z.coerce.number().int().min(0).max(250).default(10),
  ),

  /*
   * How often the listing refreshes: three hours, 240 calls a month.
   *
   * It was 600 s until 2026-12-28, sized against CoinGecko's quota alone (4,320
   * calls, 43%). The limit that broke was Vercel's: 200,000 ISR write units a
   * month at 8 KB each, and one regeneration of the 250-token listing writes up
   * to 456. Every ten minutes that is a ceiling near 2 million; every three
   * hours, about 109,000. Floor is 60 s: the Demo plan's data is no fresher.
   *
   * The routes repeat this value as a literal, because Next requires `revalidate`
   * to be static. A lower value here wins: a page follows its shortest window.
   */
  ATLAS_LISTING_REVALIDATE_SECONDS: blankAsUnset(
    z.coerce.number().int().min(60).default(10_800),
  ),
});

export type Env = z.infer<typeof envSchema>;

/** Validates a raw environment. Pure: the caller supplies the source. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  }

  /*
   * A production deploy that forgets the canonical origin would silently fall
   * back to localhost and ship it inside canonical URLs, the sitemap and
   * og:url — broken in the one way a catalogue cannot afford, and invisible.
   *
   * Keyed on VERCEL_ENV rather than NODE_ENV so that CI builds and local
   * production builds, which are not deploys, stay unaffected. VERCEL_ENV is
   * injected by Vercel ("production" | "preview" | "development"), never set by
   * hand, and is absent everywhere else.
   *
   * Its own caveat: Vercel only exposes it when "Enable access to System
   * Environment Variables" is on in project settings. With that off this guard
   * silently does nothing, so it is a safety net rather than the mechanism —
   * the mechanism is setting NEXT_PUBLIC_SITE_URL in the project.
   */
  if (
    source.VERCEL_ENV === "production" &&
    !source.NEXT_PUBLIC_SITE_URL?.trim()
  ) {
    throw new Error(
      "Invalid environment:\nNEXT_PUBLIC_SITE_URL must be set on a production deploy. " +
        "Without it the localhost default ends up in canonical URLs and the sitemap.",
    );
  }

  /*
   * The same net around the API key, added after it caught nobody.
   *
   * The key is optional by type, so a misspelled variable name or one scoped to
   * the wrong environment does not fail — it just stops the header being sent,
   * and Atlas goes on making keyless requests. That reads as working from a
   * laptop, where CoinGecko serves them, and fails on a deploy with
   * `401 Unauthorized` from a shared datacentre IP. A 401 blamed on the key
   * while the key was never sent is the worst kind of error message.
   *
   * So it is required where it matters, and the failure says which variable.
   */
  if (source.VERCEL_ENV === "production" && !source.COINGECKO_API_KEY?.trim()) {
    throw new Error(
      "Invalid environment:\nCOINGECKO_API_KEY must be set on a production deploy. " +
        "Without it Atlas calls CoinGecko unauthenticated, which a datacentre IP " +
        "gets 401 for — an error that looks like a bad key rather than a missing one.",
    );
  }

  return result.data;
}
