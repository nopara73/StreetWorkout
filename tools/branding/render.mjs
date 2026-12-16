// Regenerate web icons and preview cards with Node and ImageMagick 7. The app builds
// use the checked-in files, so neither platform needs a native SVG renderer.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = name => new URL(name, import.meta.url);

// The original Android launcher artwork and its matching web SVG are
// preserved as shipped. Derive additional sizes and cards from that SVG.
const icon = readFileSync(here("street-workout.svg"), "utf8").replaceAll("\r\n", "\n");
const emblem = icon.match(/<g transform="[^"]+">[\s\S]*?<\/g>/)?.[0];
if (!emblem) throw new Error("Missing original logo paths.");

function raster(name, svg, width, height = width) {
  execFileSync("magick", [
    "-background", "none", "-size", `${width * 4}x${height * 4}`, "svg:-",
    "-resize", `${width}x${height}`, "-strip", `PNG32:${fileURLToPath(here(name))}`,
  ], { input: svg, windowsHide: true });
}

// The original padding keeps the ribbon inside the maskable safe circle.
// Extend the graphite background to the edge for system-controlled masks.
const square = icon.replace('fill="none"', 'fill="#121416"');
raster("apple-touch-icon.png", square, 180);
raster("icon-512.png", icon, 512);
raster("maskable-512.png", square, 512);

const template = readFileSync(here("share.svg"), "utf8").replaceAll("\r\n", "\n");
const slot = /<!-- logo -->[\s\S]*?<!-- end logo -->/;
if (!slot.test(template)) throw new Error("Missing logo in the share card.");
const card = template.replace(slot, "<!-- logo -->\n  " + emblem + "\n<!-- end logo -->");
if (card !== template) writeFileSync(here("share.svg"), card);
raster("share.png", card, 1200, 630);
// GitHub uses a 2:1 canvas. Trim the same amount of background above and
// below the lettering so the mark retains its original proportions.
const github = card.replace('width="1200" height="630" viewBox="0 0 1200 630"',
  'width="1280" height="640" viewBox="0 15 1200 600"');
if (github === card) throw new Error("Check the GitHub crop against the share card viewBox.");
raster("github.png", github, 1280, 640);
