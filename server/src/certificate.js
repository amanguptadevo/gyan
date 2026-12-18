// Certificate SVG, same layout as the client's sample: tricolour frame, gold border, issuer photo, seal.
const fs = require('fs'), path = require('path');
const { Resvg } = require('@resvg/resvg-js');
const FONT_DIR = path.join(__dirname, '..', 'assets', 'fonts');
const fontFiles = fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf')).map(f => path.join(FONT_DIR, f));
const FONT_OPTS = { fitTo: { mode: 'width', value: 1600 }, font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Noto Serif' } };

// Real width of a text at font-size 100 (measured with the same bundled fonts the certificate uses), cached.
const widthCache = new Map();
function widthAt100(text, weight) {
  const key = weight + '|' + text;
  if (widthCache.has(key)) return widthCache.get(key);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4000 200" font-family="'Noto Serif', 'Noto Sans Devanagari', serif"><text x="0" y="120" font-size="100" font-weight="${weight}">${esc(text)}</text></svg>`;
  const bb = new Resvg(svg, FONT_OPTS).getBBox();
  const w = bb ? bb.width : text.length * 60;
  if (widthCache.size > 500) widthCache.clear();
  widthCache.set(key, w); return w;
}
// Biggest font size (up to `max`) that keeps `text` inside `maxWidth`.
const fitSize = (text, maxWidth, max, weight = '700', min = 36) => Math.max(min, Math.min(max, Math.floor(maxWidth / widthAt100(text, weight) * 100)));
const photo = fs.readFileSync(path.join(__dirname, '..', 'assets', 'issuer.png')).toString('base64');

// Edit these in one place. NOTE: State Emblem of India is deliberately NOT included, see README.
const ISSUER = {
  name: 'Advocate T N Sharma',
  role1: 'President - Rashtriya Lok Dal Mumbai',
  role2: 'संघर्ष स्रोत - Advocate Welfare Groups',
  phone: '9137800913',
  email: 'tnsharma0302@gmail.com',
};
const PLACE = {
  solo: { label: 'SOLO PLAYER', title: 'Certificate of Achievement', color: '#1f6f8b', quote: 'Solo Player of Largest Gyan - 26', line: 'has completed Largest Gyan - 26 as a solo player with a total of' },
  1: { label: '1st PLACE', title: 'Certificate of Excellence', color: '#b8860b', quote: 'Champion of Largest Gyan - 26', line: 'has secured 1st PLACE with a total of' },
  2: { label: '2nd PLACE', title: 'Certificate of Merit', color: '#8a8d93', quote: 'Runner-up of Largest Gyan - 26', line: 'has secured 2nd PLACE with a total of' },
  3: { label: '3rd PLACE', title: 'Certificate of Achievement', color: '#a0612f', quote: 'Third place of Largest Gyan - 26', line: 'has secured 3rd PLACE with a total of' },
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function certificateSVG({ name, rank, total, date, matchCode }) {
  const P = PLACE[rank]; if (!P) return null;   // rank is 1, 2, 3 or 'solo'
  const nameSize = fitSize(String(name), 1300, 86);                        // long / wide names shrink instead of running off the page
  const pts = `${total} POINTS`, ptsSize = fitSize(pts, 700, 68);
  const ptsW = Math.round(widthAt100(pts, '700') * ptsSize / 100);
  const boxW = Math.max(480, ptsW + 120), boxX = 800 - boxW / 2;          // box grows with big scores
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1066" font-family="'Noto Serif', 'Noto Sans Devanagari', Georgia, serif">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e27a"/><stop offset=".5" stop-color="${P.color}"/><stop offset="1" stop-color="#7a5a10"/></linearGradient>
<clipPath id="c"><circle cx="210" cy="872" r="86"/></clipPath></defs>
<rect width="1600" height="1066" fill="#fdfbf5"/>
<rect x="0" y="0" width="1600" height="26" fill="#FF9933"/><rect x="0" y="26" width="1600" height="26" fill="#fff"/><rect x="0" y="52" width="1600" height="26" fill="#138808"/>
<rect x="30" y="100" width="1540" height="930" rx="10" fill="none" stroke="url(#g)" stroke-width="14"/>
<rect x="52" y="122" width="1496" height="886" rx="6" fill="none" stroke="url(#g)" stroke-width="3"/>
<text x="800" y="230" text-anchor="middle" font-size="84" font-weight="700" fill="${P.color}">${P.title}</text>
<text x="800" y="310" text-anchor="middle" font-size="54" font-weight="700" fill="#10214b">Largest Gyan - 26 • ${P.label}</text>
<text x="800" y="348" text-anchor="middle" font-size="24" fill="#444">Educational game  •  Junior KG to PhD  •  Advocate T. N Sharma &amp; Notary</text>
<text x="800" y="389" text-anchor="middle" font-size="34" fill="#10214b">This is to certify that</text>
<text x="800" y="480" text-anchor="middle" font-size="${nameSize}" font-weight="700" fill="#7a4a0a">${esc(name)}</text>
<text x="800" y="550" text-anchor="middle" font-size="36" fill="#10214b">${P.line}</text>
<rect x="${boxX}" y="580" width="${boxW}" height="110" rx="14" fill="none" stroke="${P.color}" stroke-width="3"/>
<text x="800" y="660" text-anchor="middle" font-size="${ptsSize}" font-weight="700" fill="#10214b">${esc(pts)}</text>
<rect x="470" y="725" width="660" height="56" fill="url(#g)"/><text x="800" y="766" text-anchor="middle" font-size="34" font-weight="700" fill="#fff">${esc(P.quote)}</text>
<text x="330" y="826" font-size="30" font-weight="700" fill="#10214b">Date: ${esc(date)}</text>
<text x="330" y="858" font-size="24" fill="#444">Match: ${esc(matchCode)}</text>
<image href="data:image/png;base64,${photo}" x="124" y="786" width="172" height="172" clip-path="url(#c)"/>
<circle cx="210" cy="872" r="88" fill="none" stroke="url(#g)" stroke-width="5"/>
<text x="210" y="985" text-anchor="middle" font-size="20" fill="#10214b">${esc(ISSUER.name)}</text>
<line x1="390" y1="880" x2="900" y2="880" stroke="#333"/>
<text x="645" y="912" text-anchor="middle" font-size="26" font-weight="700" fill="#10214b">${esc(ISSUER.name)}</text>
<text x="645" y="942" text-anchor="middle" font-size="22" fill="#10214b">${esc(ISSUER.role1)}</text>
<text x="645" y="968" text-anchor="middle" font-size="22" fill="#10214b">${esc(ISSUER.role2)}</text>
<circle cx="1385" cy="860" r="92" fill="url(#g)"/><circle cx="1385" cy="860" r="72" fill="none" stroke="#fff" stroke-width="3"/>
<text x="1385" y="855" text-anchor="middle" font-size="24" font-weight="700" fill="#fff">OFFICIAL</text><text x="1385" y="885" text-anchor="middle" font-size="24" font-weight="700" fill="#fff">SEAL</text>
<rect x="300" y="1000" width="1000" height="44" rx="8" fill="#10214b"/>
<text x="800" y="1031" text-anchor="middle" font-size="26" font-family="Arial, sans-serif" fill="#f6e27a">Contact: ${esc(ISSUER.phone)}  |  ${esc(ISSUER.email)}</text>
</svg>`;
}

// PNG for the phone app (easy to show and to share). Fonts are bundled so the Hindi line always renders.
function certificatePNG(args) {
  const svg = certificateSVG(args); if (!svg) return null;
  return new Resvg(svg, FONT_OPTS).render().asPng();
}
module.exports = { certificateSVG, certificatePNG };
