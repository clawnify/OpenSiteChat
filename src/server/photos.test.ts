import { describe, expect, it } from "vitest";
import {
  decodePhoto,
  deletePhotos,
  keepRecentPhotos,
  MAX_PHOTO_BYTES,
  photoKeys,
  photoPrefix,
  PHOTO_NAME,
  sniffPhoto,
  toDataUrl,
} from "./photos.js";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
const bytes = (s: string) => new TextEncoder().encode(s);

describe("sniffPhoto", () => {
  it("knows a photo by its first bytes", () => {
    expect(sniffPhoto(JPEG)).toBe("image/jpeg");
    expect(sniffPhoto(PNG)).toBe("image/png");
    expect(sniffPhoto(WEBP)).toBe("image/webp");
  });

  it("refuses SVG, GIF, HTML and anything too short to tell", () => {
    expect(sniffPhoto(bytes('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'))).toBeNull();
    expect(sniffPhoto(bytes("GIF89a......"))).toBeNull();
    expect(sniffPhoto(bytes("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffPhoto(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});

describe("decodePhoto", () => {
  it("returns the bytes and the type they really are", () => {
    const d = decodePhoto(toDataUrl(PNG, "image/png"));
    expect("error" in d).toBe(false);
    if (!("error" in d)) {
      expect(d.type).toBe("image/png");
      expect(Array.from(d.bytes)).toEqual(Array.from(PNG));
    }
  });

  it("goes by the bytes, not by what the sender calls them", () => {
    // A page dressed as a PNG is still a page.
    const url = "data:image/png;base64," + btoa("<html><script>alert(1)</script></html>");
    expect(decodePhoto(url)).toEqual({ error: "photoType" });
    // And a real JPEG labelled as something else is still a JPEG.
    const d = decodePhoto(toDataUrl(JPEG, "image/webp"));
    expect("error" in d ? d.error : d.type).toBe("image/jpeg");
  });

  it("says why it refused", () => {
    expect(decodePhoto(42)).toEqual({ error: "photoUnreadable" });
    expect(decodePhoto("https://example.test/a.jpg")).toEqual({ error: "photoUnreadable" });
    expect(decodePhoto("data:text/html;base64,PGh0bWw+")).toEqual({ error: "photoUnreadable" });
    expect(decodePhoto("data:image/jpeg;base64,***")).toEqual({ error: "photoUnreadable" });
    const big = new Uint8Array(MAX_PHOTO_BYTES + 1);
    big.set(JPEG);
    expect(decodePhoto(toDataUrl(big, "image/jpeg"))).toEqual({ error: "photoTooLarge" });
    expect(decodePhoto("data:image/jpeg;base64," + "A".repeat(3_000_000))).toEqual({ error: "photoTooLarge" });
  });
});

describe("keepRecentPhotos", () => {
  const turns = [
    { role: "visitor", body: "a", photos: ["1", "2", "3"] },
    { role: "assistant", body: "b" },
    { role: "visitor", body: "c", photos: ["4", "5"] },
    { role: "visitor", body: "d", photos: ["6"] },
  ];

  it("keeps the newest and counts what it left out on each turn", () => {
    const out = keepRecentPhotos(turns, 4);
    expect(out.map((t) => t.photos)).toEqual([["3"], undefined, ["4", "5"], ["6"]]);
    expect(out.map((t) => t.photosNotShown)).toEqual([2, undefined, 0, 0]);
  });

  it("shows none when there is no room, and adds to a count already there", () => {
    const out = keepRecentPhotos([{ body: "x", photos: ["1"], photosNotShown: 2 }], 0);
    expect(out[0].photos).toEqual([]);
    expect(out[0].photosNotShown).toBe(3);
  });

  it("is stable when run twice", () => {
    const once = keepRecentPhotos(turns, 4);
    expect(keepRecentPhotos(once, 4)).toEqual(once);
  });
});

describe("stored keys", () => {
  it("reads the column whatever is in it", () => {
    expect(photoKeys('["photos/m/c/x"]')).toEqual(["photos/m/c/x"]);
    expect(photoKeys("[]")).toEqual([]);
    expect(photoKeys("not json")).toEqual([]);
    expect(photoKeys('{"a":1}')).toEqual([]);
    expect(photoKeys('["ok", 3, null]')).toEqual(["ok"]);
    expect(photoKeys(null)).toEqual([]);
  });

  it("puts a conversation's photos under its mascot", () => {
    expect(photoPrefix("m1", "c1")).toBe("photos/m1/c1/");
    expect(photoPrefix("m1")).toBe("photos/m1/");
    expect("photos/m1/c1/".startsWith(photoPrefix("m1"))).toBe(true);
  });

  it("takes only a stored name in a URL, never a path", () => {
    expect(PHOTO_NAME.test(crypto.randomUUID())).toBe(true);
    expect(PHOTO_NAME.test("../../m2/c2/" + crypto.randomUUID())).toBe(false);
    expect(PHOTO_NAME.test("x".repeat(36))).toBe(false);
  });
});

describe("deletePhotos", () => {
  it("deletes every page under the prefix and nothing else", async () => {
    const keys = [
      ...Array.from({ length: 2500 }, (_, i) => `photos/m1/c${i % 7}/${i}`),
      "photos/m10/c1/keep",
      "photos/m2/c1/keep",
    ];
    const store = new Set(keys);
    const bucket = {
      async list({ prefix, cursor }: { prefix: string; cursor?: string }) {
        // Like R2's, the cursor marks where the last page stopped, so deleting
        // what was listed does not move the next page.
        const all = [...store].filter((k) => k.startsWith(prefix) && (!cursor || k > cursor)).sort();
        const page = all.slice(0, 1000);
        const truncated = all.length > 1000;
        return { objects: page.map((key) => ({ key })), truncated, cursor: truncated ? page[page.length - 1] : undefined };
      },
      async delete(k: string[]) {
        k.forEach((x) => store.delete(x));
      },
    } as unknown as R2Bucket;
    await deletePhotos(bucket, photoPrefix("m1"));
    expect([...store].sort()).toEqual(["photos/m10/c1/keep", "photos/m2/c1/keep"]);
  });

  it("does nothing without a bucket", async () => {
    await expect(deletePhotos(undefined, "photos/m1/")).resolves.toBeUndefined();
  });
});
