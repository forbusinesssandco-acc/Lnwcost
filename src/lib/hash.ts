export async function sha256Hex(bytes: BufferSource): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function bufferToBase64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let binary = "";
  const size = 0x8000;
  for (let index = 0; index < view.length; index += size) {
    binary += String.fromCharCode(...view.subarray(index, index + size));
  }
  return btoa(binary);
}
