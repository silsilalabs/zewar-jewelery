import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../brand/theme.css", import.meta.url), {
  encoding: "utf8",
});
const dark = Object.fromEntries(
  [...css.matchAll(/--(?:sl|zw)-([a-z-]+): (#[0-9a-f]{6});/g)].map((match) => [
    match[1],
    match[2],
  ]),
);

function channels(hex) {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}

function luminance(hex) {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [light, dim] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dim + 0.05);
}

const backgrounds = ["canvas", "surface", "surface-raised", "sunken"];

test("the dark backgrounds and lines are sapphire, not the package's plum", () => {
  for (const name of [...backgrounds, "line", "control-border"]) {
    const [r, g, b] = channels(dark[name]);
    assert.ok(b > g && g > r, `${name} ${dark[name]} isn't blue`);
  }
});

test("dark text and control borders stand out on every dark background", () => {
  for (const name of backgrounds) {
    assert.ok(contrast(dark.text, dark[name]) >= 7, `text on ${name}`);
    assert.ok(contrast(dark.muted, dark[name]) >= 4.5, `muted on ${name}`);
    assert.ok(
      contrast(dark["control-border"], dark[name]) >= 3,
      `control border on ${name}`,
    );
  }
  assert.ok(contrast(dark.muted, dark["rate-bg"]) >= 4.5, "muted on a rate");
});
