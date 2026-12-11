// Photos a visitor attaches to a message: a picture of the stuck window says
// more than three sentences about it.
//
// The widget shrinks every photo in the browser before it is sent (longest
// side 1280px, JPEG), which keeps uploads small on a phone connection and drops
// the location a camera writes into the file. The server still checks every
// byte it is given, because the upload route is public: only JPEG, PNG and
// WebP, recognised by their first bytes rather than by what the sender claims.
//
// Photos live in the app's file bucket under photos/<mascot>/<conversation>/,
// so deleting a mascot can clear its photos by prefix without reading a row.

export const MAX_PHOTOS_PER_MESSAGE = 3;
export const MAX_PHOTOS_PER_CONVERSATION = 10;
/** Decoded size of one photo. A 1280px JPEG is usually 150 to 400 KB. */
export const MAX_PHOTO_BYTES = 1_500_000;
/** Photos one mascot takes in a day, across every conversation. The other
 *  limits are per message, per conversation and per address per minute, and a
 *  new conversation is free to open, so this is the backstop that bounds what a
 *  scripted sender can store, as the daily reply ceiling bounds what it spends. */
export const MAX_PHOTOS_PER_DAY = 200;
/** Photos the model is shown per answer, the most recent ones. Each costs
 *  about as much as a page of text, every time the conversation is answered. */
export const MAX_PHOTOS_IN_PROMPT = 4;
/** Longest base64 data URL accepted for one photo. */
export const MAX_PHOTO_DATA_URL = Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 64;

export type PhotoType = "image/jpeg" | "image/png" | "image/webp";

/** What a file is, by its first bytes; null for anything that is not a photo
 *  this app takes (SVG, which can carry script, is deliberately not one). */
export function sniffPhoto(b: Uint8Array): PhotoType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

/** Why a photo was refused; the route turns it into the visitor's language. */
export type PhotoProblem = "photoTooLarge" | "photoUnreadable" | "photoType";

/**
 * A photo as the widget sends it (a base64 data URL), checked. Returns the
 * bytes and their real type, or why it was refused.
 */
export function decodePhoto(dataUrl: unknown): { bytes: Uint8Array; type: PhotoType } | { error: PhotoProblem } {
  if (typeof dataUrl !== "string") return { error: "photoUnreadable" };
  if (dataUrl.length > MAX_PHOTO_DATA_URL) return { error: "photoTooLarge" };
  const m = /^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!m) return { error: "photoUnreadable" };
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(m[1]), (ch) => ch.charCodeAt(0));
  } catch {
    return { error: "photoUnreadable" };
  }
  if (bytes.length > MAX_PHOTO_BYTES) return { error: "photoTooLarge" };
  const type = sniffPhoto(bytes);
  if (!type) return { error: "photoType" };
  return { bytes, type };
}

export function toDataUrl(bytes: Uint8Array, type: string): string {
  let binary = "";
  // In slices: spreading a whole photo into one call overflows the stack.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `data:${type};base64,${btoa(binary)}`;
}

export function photoPrefix(mascotId: string, conversationId?: string): string {
  return conversationId ? `photos/${mascotId}/${conversationId}/` : `photos/${mascotId}/`;
}

/** The last part of a stored key, which is what the inbox's photo URL carries. */
export const PHOTO_NAME = /^[0-9a-f-]{36}$/;

/** The stored list of keys on a message row. */
export function photoKeys(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Keep only the most recent `max` photos across a conversation, newest first,
 * and note on each turn how many of its own were left out, so the model knows
 * a photo existed even when it is no longer shown one.
 */
export function keepRecentPhotos<T extends { photos?: string[]; photosNotShown?: number }>(
  turns: T[],
  max: number,
): Array<T & { photosNotShown?: number }> {
  let room = max;
  const out: Array<T & { photosNotShown?: number }> = new Array(turns.length);
  for (let i = turns.length - 1; i >= 0; i--) {
    const all = turns[i].photos ?? [];
    if (!all.length) {
      out[i] = turns[i];
      continue;
    }
    const kept = all.slice(Math.max(0, all.length - room));
    room -= kept.length;
    // Added to, not set: the caller may already have left some out.
    out[i] = { ...turns[i], photos: kept, photosNotShown: (turns[i].photosNotShown ?? 0) + all.length - kept.length };
  }
  return out;
}

/** Remove every photo under a prefix. R2 lists and deletes up to 1000 at a time. */
export async function deletePhotos(bucket: R2Bucket | undefined, prefix: string): Promise<void> {
  if (!bucket) return;
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, cursor });
    if (page.objects.length) await bucket.delete(page.objects.map((o) => o.key));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}
