import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// In jsdom, ArrayBuffer/Uint8Array can belong to jsdom's VM realm while globalThis.crypto.subtle
// is Node's WebCrypto implementation, which rejects cross-realm ArrayBuffer instances.
// Normalizing cross-realm ArrayBuffer inputs to Uint8Array views makes WebCrypto work cleanly.
if (globalThis.crypto?.subtle) {
  const subtle = globalThis.crypto.subtle;
  const toCrossRealmSafeBufferSource = (value: unknown): unknown => {
    if (
      value &&
      typeof value === "object" &&
      Object.prototype.toString.call(value) === "[object ArrayBuffer]"
    ) {
      return new Uint8Array(value as ArrayBuffer);
    }
    return value;
  };

  const origEncrypt = subtle.encrypt.bind(subtle);
  subtle.encrypt = (algorithm, key, data) =>
    origEncrypt(
      algorithm,
      key,
      toCrossRealmSafeBufferSource(data) as BufferSource
    );

  const origDecrypt = subtle.decrypt.bind(subtle);
  subtle.decrypt = (algorithm, key, data) =>
    origDecrypt(
      algorithm,
      key,
      toCrossRealmSafeBufferSource(data) as BufferSource
    );

  const origImportKey = subtle.importKey.bind(subtle);
  subtle.importKey = ((
    format: KeyFormat,
    keyData: BufferSource | JsonWebKey,
    algorithm: AlgorithmIdentifier | HmacImportParams | RsaHashedImportParams | EcKeyImportParams,
    extractable: boolean,
    keyUsages: KeyUsage[]
  ) =>
    origImportKey(
      format as Exclude<KeyFormat, "jwk">,
      format === "jwk"
        ? (keyData as BufferSource)
        : (toCrossRealmSafeBufferSource(keyData) as BufferSource),
      algorithm,
      extractable,
      keyUsages
    )) as typeof subtle.importKey;
}

// Mock window.matchMedia for Chakra UI / next-themes
Object.defineProperty(window, "matchMedia", {
  writable: true,
  configurable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock ResizeObserver for Chakra UI / Recharts
class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

if (!globalThis.ResizeObserver) {
  Object.defineProperty(globalThis, "ResizeObserver", {
    writable: true,
    configurable: true,
    value: ResizeObserverMock,
  });
}

// Mock IntersectionObserver for Framer Motion / lazy components
class IntersectionObserverMock {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds: ReadonlyArray<number> = [];
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  takeRecords = vi.fn().mockReturnValue([]);
}

if (!globalThis.IntersectionObserver) {
  Object.defineProperty(globalThis, "IntersectionObserver", {
    writable: true,
    configurable: true,
    value: IntersectionObserverMock,
  });
}

// Mock scrollTo and scrollIntoView for jsdom
window.scrollTo = vi.fn();
if (!Element.prototype.scrollTo) {
  Element.prototype.scrollTo = vi.fn();
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = vi.fn();
}

afterEach(() => {
  cleanup();
});
