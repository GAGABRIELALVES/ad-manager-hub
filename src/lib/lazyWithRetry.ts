import { lazy } from "react";

export function lazyWithRetry(
  importFn: () => Promise<{ default: React.ComponentType<any> }>,
  retries = 3
) {
  return lazy(async () => {
    for (let i = 0; i < retries; i++) {
      try {
        return await importFn();
      } catch (err) {
        if (i === retries - 1) throw err;
        await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
      }
    }
    return importFn();
  });
}
