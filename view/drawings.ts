/** Hand-drawn SVGs. They use CSS variables, so style.css sets their colours. */
export const CRACKER = `<svg viewBox="0 0 360 120">
  <g class="half left">
    <path d="M8 22 L64 40 L64 80 L8 98 L22 79 L8 60 L22 41 Z" fill="var(--gold)"/>
    <path d="M64 40 C78 52 78 68 64 80 L84 88 L180 88 L180 32 L84 32 Z" fill="var(--paper-red)"/>
    <path d="M64 38 Q75 60 64 82" fill="none" stroke="var(--ribbon)" stroke-width="6" stroke-linecap="round"/>
    <path d="M112 32 V88 M136 32 V88" stroke="var(--gold)" stroke-width="5"/>
  </g>
  <g class="half right">
    <path d="M352 22 L296 40 L296 80 L352 98 L338 79 L352 60 L338 41 Z" fill="var(--gold)"/>
    <path d="M296 40 C282 52 282 68 296 80 L276 88 L180 88 L180 32 L276 32 Z" fill="var(--paper-red)"/>
    <path d="M296 38 Q285 60 296 82" fill="none" stroke="var(--ribbon)" stroke-width="6" stroke-linecap="round"/>
    <path d="M248 32 V88 M224 32 V88" stroke="var(--gold)" stroke-width="5"/>
  </g>
  <g class="bang" fill="var(--gold)">
    <path d="M180 4 L190 40 L222 18 L204 50 L240 60 L204 70 L222 102 L190 80 L180 116 L170 80 L138 102 L156 70 L120 60 L156 50 L138 18 L170 40 Z"/>
  </g>
</svg>`;

export const HAT = `<svg viewBox="0 0 120 64">
  <path d="M6 58 L10 16 L30 36 L44 8 L60 34 L76 8 L90 36 L110 16 L114 58 Z" fill="var(--hat)" stroke="var(--hat-edge)" stroke-width="2" stroke-linejoin="round"/>
  <path d="M8 46 Q60 54 112 46" fill="none" stroke="var(--hat-edge)" stroke-width="1.5"/>
  <path d="M44 8 L47 50 M76 8 L73 50" stroke="var(--hat-edge)" stroke-width="1" opacity=".5"/>
</svg>`;
