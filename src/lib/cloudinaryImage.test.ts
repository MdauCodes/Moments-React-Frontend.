import { test } from "node:test";
import assert from "node:assert/strict";
import { cloudinaryOptimized, sizedImage } from "./cloudinaryImage.ts";

const OWN = "https://img.momentspackaging.com/o/combos/abc.png";

test("own picture: src is a mid-size WebP copy, never the original", () => {
  const p = sizedImage(OWN, "64px");
  assert.equal(p.src, "https://img.momentspackaging.com/w480/combos/abc.png");
  assert.equal(p.sizes, "64px");
  assert.ok(!p.srcSet!.includes("/o/"));
});

test("own picture: srcSet lists only widths the server makes, each with its true width", () => {
  const p = sizedImage(OWN, "100vw");
  const entries = p.srcSet!.split(", ");
  assert.equal(entries[0], "https://img.momentspackaging.com/w96/combos/abc.png 96w");
  assert.equal(entries.at(-1), "https://img.momentspackaging.com/w960/combos/abc.png 960w");
  for (const e of entries) {
    const [u, w] = e.split(" ");
    assert.equal(u, cloudinaryOptimized(OWN, parseInt(w, 10)));
    assert.ok(u.includes(`/w${parseInt(w, 10)}/`));
  }
});

test("Cloudinary picture gets transformed copies", () => {
  const p = sizedImage("https://res.cloudinary.com/x/image/upload/v1/a.jpg", "48px", 160);
  assert.equal(p.src, "https://res.cloudinary.com/x/image/upload/f_auto,q_auto,w_160/v1/a.jpg");
  assert.match(p.srcSet!, /w_96\/v1\/a\.jpg 96w/);
});

test("other addresses and empty ones pass through with no srcSet", () => {
  assert.deepEqual(sizedImage("blob:http://localhost/1", "64px"), { src: "blob:http://localhost/1" });
  assert.deepEqual(sizedImage("/assets/a.png", "64px"), { src: "/assets/a.png" });
  assert.deepEqual(sizedImage(null, "64px"), { src: "" });
});
