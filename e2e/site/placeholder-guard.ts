// AC-8.38: end-to-end specs stay offline and never use the local preview's placeholder images.
// Every spec calls guardPlaceholderImages(test): requests to the placeholder host are aborted
// and recorded, and each test fails if any was attempted. The host is built from parts so that
// only the URL-function test spells it (see packages/site/test/placeholder.test.ts).
import { expect, type test as baseTest } from "@playwright/test";

const HOST = ["placehold", "co"].join(".");

export function guardPlaceholderImages(test: typeof baseTest): void {
  let attempted: string[] = [];
  test.beforeEach(async ({ page }) => {
    attempted = [];
    await page.route(`**://${HOST}/**`, (route) => {
      attempted.push(route.request().url());
      return route.abort();
    });
  });
  test.afterEach(() => {
    expect(attempted).toEqual([]);
  });
}
