import { expect, test } from "bun:test";

import { mapMime, mimeFromName } from "../shared/mime.ts";

test("maps each supported kind to the Decisions block type", () => {
  expect(mapMime("audio/wav")).toEqual({ block: "audio", mimeType: "audio/wav" });
  expect(mapMime("audio/x-wav; charset=binary")).toEqual({ block: "audio", mimeType: "audio/wav" });
  expect(mapMime("audio/webm")).toEqual({ block: "audio", mimeType: "audio/webm" });
  expect(mapMime("application/pdf")).toEqual({ block: "document", mimeType: "application/pdf" });
  expect(mapMime("image/jpg")).toEqual({ block: "image", mimeType: "image/jpeg" });
  expect(mapMime("image/png")).toEqual({ block: "image", mimeType: "image/png" });
  expect(mapMime("video/webm")).toEqual({ block: "video", mimeType: "video/webm" });
  expect(mapMime("video/quicktime")).toEqual({ block: "video", mimeType: "video/mov" });
  expect(mapMime("video/mp4")).toEqual({ block: "video", mimeType: "video/mp4" });
});

test("rejects types the Decisions API does not take as a media block", () => {
  expect(mapMime("text/plain")).toBeNull();
  expect(mapMime("application/json")).toBeNull();
  expect(mapMime("")).toBeNull();
});

test("infers a mime from the file name when the browser omits one", () => {
  expect(mimeFromName("invoice.pdf")).toBe("application/pdf");
  expect(mimeFromName("clip.MP4")).toBe("video/mp4");
  expect(mimeFromName("notes.txt")).toBeNull();
});
