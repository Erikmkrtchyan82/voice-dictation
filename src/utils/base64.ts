// Decodes a base64 string (audio transported over chrome.runtime messaging)
// into raw bytes for the STT request body. Imported by the background worker
// and unit tests only (kept out of the content script to avoid a shared build
// chunk that would break the classic content script).
export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
