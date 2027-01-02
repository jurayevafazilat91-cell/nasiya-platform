// node scripts/app-icon.mjs: draws the mobile app's icon into mobile/assets. The letter N whose last stem ends in the
// product's star (app/icon.svg); mobile/app.json says which file is for what.
import sharp from "sharp";

const SIZE = 1024;
const defs = `<defs>
  <linearGradient id="back" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#8f67f0"/><stop offset=".5" stop-color="#6a3fd0"/><stop offset="1" stop-color="#3d2480"/></linearGradient>
  <radialGradient id="light" cx=".3" cy=".08" r=".8"><stop stop-color="#fff" stop-opacity=".26"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="282" x2="0" y2="768"><stop stop-color="#fff"/><stop offset="1" stop-color="#dccfff"/></linearGradient>
  <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dy="18" stdDeviation="22" flood-color="#1c0d4a" flood-opacity=".38"/></filter>
</defs>`;
const back = `<rect width="${SIZE}" height="${SIZE}" fill="url(#back)"/><rect width="${SIZE}" height="${SIZE}" fill="url(#light)"/>`;
const sign = (ink) => `<path d="M322 704V346L682 704V612" fill="none" stroke="${ink}" stroke-width="128" stroke-linecap="round" stroke-linejoin="round"/>
  <path fill="#fff" transform="translate(526 190) scale(13.667)" d="M12 0c.9 7.2 4.8 11.1 12 12-7.2.9-11.1 4.8-12 12-.9-7.2-4.8-11.1-12-12C7.2 11.1 11.1 7.2 12 0Z"/>`;

// The sign around the middle of the picture; (534, 498) is its own middle.
const placed = (scale, body) => `<g transform="translate(512 512) scale(${scale}) translate(-534 -498)">${body}</g>`;
const shaded = (scale) => placed(scale, `<g filter="url(#shadow)">${sign("url(#ink)")}</g>`);
// Android cuts the picture to a shape of its own: only a circle of 66/108 of it is sure to be seen.
const ANDROID = 0.7;

const draw = (body) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">${defs}${body}</svg>`)).png({ compressionLevel: 9 });
const file = (name) => `mobile/assets/${name}.png`;

await Promise.all([
  draw(back + shaded(1.06)).removeAlpha().toFile(file("icon")), // the App Store takes no transparency
  draw(back).removeAlpha().toFile(file("android-icon-background")),
  draw(shaded(ANDROID)).toFile(file("android-icon-foreground")),
  draw(placed(ANDROID, sign("#fff"))).toFile(file("android-icon-monochrome")), // the phone paints it, so no shadow
  draw(`<clipPath id="tile"><rect width="${SIZE}" height="${SIZE}" rx="236"/></clipPath><g clip-path="url(#tile)">${back}${shaded(1.06)}</g>`).toFile(file("splash-icon")),
]);
