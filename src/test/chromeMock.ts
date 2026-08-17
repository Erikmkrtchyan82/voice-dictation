import { vi } from "vitest";

// Minimal in-memory stand-in for the subset of chrome.storage.local the code
// uses. Returns an accessor so tests can assert what was persisted.
export function installChromeStorageMock(
  initial: Record<string, unknown> = {},
) {
  let store: Record<string, unknown> = { ...initial };

  const local = {
    get: vi.fn(async (key: string) =>
      key in store ? { [key]: store[key] } : {},
    ),
    set: vi.fn(async (items: Record<string, unknown>) => {
      store = { ...store, ...items };
    }),
  };

  (globalThis as unknown as { chrome: unknown }).chrome = {
    storage: { local },
  };

  return {
    local,
    read: () => store,
  };
}
