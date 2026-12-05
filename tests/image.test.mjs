import test from "node:test";
import assert from "node:assert/strict";
import { kindFromBytes, kindFromMime, kindFromName } from "../src/lib/image.ts";

const bytes = (...values) => new Uint8Array(values);
const ascii = (text) => Array.from(text).map((character) => character.charCodeAt(0));

test("the bytes decide the kind when the browser gives no type", () => {
  assert.equal(kindFromBytes(bytes(0x89, ...ascii("PNG"), 0x0d, 0x0a, 0x1a, 0x0a)), "png");
  assert.equal(kindFromBytes(bytes(0xff, 0xd8, 0xff, 0xe0)), "jpeg");
  assert.equal(kindFromBytes(bytes(...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"))), "webp");
  assert.equal(kindFromBytes(bytes(...ascii("GIF89a"))), "gif");
});

test("an iPhone HEIC file is recognised from its ftyp brand", () => {
  for (const brand of ["heic", "heix", "mif1", "hevc"]) {
    const header = new Uint8Array([0, 0, 0, 0x18, ...ascii("ftyp"), ...ascii(brand)]);
    assert.equal(kindFromBytes(header), "heic", brand);
  }
});

test("a file that is not a picture is not guessed into one", () => {
  assert.equal(kindFromBytes(bytes(...ascii("not an image"))), null);
  assert.equal(kindFromName("notes.txt"), null);
  assert.equal(kindFromMime("application/pdf"), null);
});

test("the name covers pickers that send no type", () => {
  assert.equal(kindFromName("IMG_0421.JPG"), "jpeg");
  assert.equal(kindFromName("photo.heic"), "heic");
  assert.equal(kindFromName("picture.webp"), "webp");
  assert.equal(kindFromName(""), null);
});

test("the browser's own type wins when it has one", () => {
  assert.equal(kindFromMime("image/jpeg"), "jpeg");
  assert.equal(kindFromMime("IMAGE/HEIC"), "heic");
  assert.equal(kindFromMime(""), null);
  assert.equal(kindFromMime(undefined), null);
});
