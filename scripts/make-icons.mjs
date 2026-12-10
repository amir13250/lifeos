// تولید آیکن‌های PWA از SVG با sharp (اجرا: node scripts/make-icons.mjs)
import sharp from "sharp";
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6d5efc"/><stop offset="1" stop-color="#b06bff"/></linearGradient></defs>
<rect width="512" height="512" rx="${pad ? 0 : 112}" fill="url(#g)"/>
<g transform="translate(256 256) scale(${pad ? 0.8 : 1})">
<circle r="120" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="30"/>
<path d="M0 -120 A120 120 0 1 1 -104 60" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round"/>
<circle r="34" fill="#fff"/>
<circle cx="104" cy="-60" r="16" fill="#ffd36b"/>
</g></svg>`;
const out = async (name, size, pad) => sharp(Buffer.from(svg(pad))).resize(size, size).png().toFile(`public/icons/${name}`);
await out("icon-192.png", 192, false);
await out("icon-512.png", 512, false);
await out("maskable-512.png", 512, true);
await out("apple-touch-icon.png", 180, true);
console.log("icons ok");
