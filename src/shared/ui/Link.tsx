import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * `next/link` without prefetch, and the only link Atlas uses.
 *
 * By default every link that scrolls into view is prefetched. Here a prefetch is
 * not free: it hits an ISR page, and a page past its window gets regenerated and
 * written again. One visitor scrolling 250 rows could rewrite 250 token pages
 * nobody opened, against a monthly allowance of ISR writes.
 *
 * Navigation stays client-side; the page is fetched on click. ESLint forbids
 * importing `next/link` anywhere else.
 */
export function Link(props: Omit<ComponentProps<typeof NextLink>, "prefetch">) {
  return <NextLink {...props} prefetch={false} />;
}
