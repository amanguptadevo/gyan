// Square score card (1080x1080) for sharing a result on WhatsApp / Instagram. Everybody gets one, not only the top 3.
const fs = require('fs'), path = require('path');
const { Resvg } = require('@resvg/resvg-js');
const FONT_DIR = path.join(__dirname, '..', 'assets', 'fonts');
const fontFiles = fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf')).map(f => path.join(FONT_DIR, f));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 >= 11 && n % 100 <= 13) ? 0 : Math.min(n % 10, 4) % 4] || 'th');
const LEVEL = { junior: 'Junior', school: 'School', college: 'College', phd: 'PhD' };

function scorecardSVG({ name, rank, total, players, mode, level, rounds, date }) {
  const solo = mode === 'single';
  const medal = solo ? '#1b6fe0' : rank === 1 ? '#f6c445' : rank === 2 ? '#c0c4cc' : rank === 3 ? '#cd7f32' : '#3b4a8f';
  const headline = solo ? 'SOLO RUN' : rank <= 3 ? `${ord(rank)} PLACE` : `FINISHED ${ord(rank)}`;
  const sub = solo ? 'completed all rounds' : `out of ${players} players`;
  const shortName = String(name).length > 18 ? String(name).slice(0, 17) + '…' : String(name);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1080" font-family="'Noto Serif', serif">
<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14225a"/><stop offset="1" stop-color="#0b1437"/></linearGradient></defs>
<rect width="1080" height="1080" fill="url(#bg)"/>
<rect y="0" width="1080" height="14" fill="#FF9933"/><rect y="14" width="1080" height="14" fill="#fff"/><rect y="28" width="1080" height="14" fill="#138808"/>
<text x="540" y="170" text-anchor="middle" font-size="96" font-weight="700" fill="#f6c445" letter-spacing="6">GYAN 26</text>
<circle cx="540" cy="430" r="190" fill="none" stroke="${medal}" stroke-width="14"/>
<circle cx="540" cy="430" r="166" fill="${medal}" opacity="0.18"/>
<text x="540" y="452" text-anchor="middle" font-size="${headline.length > 11 ? 64 : 84}" font-weight="700" fill="${medal}">${esc(headline)}</text>
<text x="540" y="506" text-anchor="middle" font-size="34" fill="#c9d3f5">${esc(sub)}</text>
<text x="540" y="715" text-anchor="middle" font-size="64" font-weight="700" fill="#ffffff">${esc(shortName)}</text>
<text x="540" y="840" text-anchor="middle" font-size="130" font-weight="700" fill="#f6c445">${esc(total)}</text>
<text x="540" y="890" text-anchor="middle" font-size="36" fill="#c9d3f5" letter-spacing="8">POINTS</text>
<text x="540" y="965" text-anchor="middle" font-size="30" fill="#8fa0dc">${esc(LEVEL[level] || level)} level · ${esc(rounds)} rounds · ${esc(date)}</text>
<text x="540" y="1032" text-anchor="middle" font-size="34" font-weight="700" fill="#ff9933">Can you beat my score?</text>
</svg>`;
}
function scorecardPNG(args) {
  return new Resvg(scorecardSVG(args), { fitTo: { mode: 'width', value: 1080 },
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Noto Serif' } }).render().asPng();
}
module.exports = { scorecardSVG, scorecardPNG };
