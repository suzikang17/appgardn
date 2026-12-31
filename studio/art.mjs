const star = (x, y, r) =>
  `<path transform="translate(${x} ${y}) scale(${r / 10})" d="M0-11Q1-1 10 0Q1 1 0 11Q-1 1-10 0Q-1-1 0-11" fill="currentColor" stroke="none"/>`;
const vinyl = `<circle cx="170" cy="108" r="81" fill="currentColor"/><g stroke="var(--tint)" stroke-width="1" opacity=".7">${[44, 50, 54, 60, 68, 71, 76].map((r) => `<circle cx="170" cy="108" r="${r}"/>`).join('')}</g><circle cx="170" cy="108" r="32" fill="var(--accent)"/><circle cx="170" cy="108" r="5" fill="var(--paper)"/><path d="M235 43h30v80l-21 29" stroke-width="6"/><path d="M244 143l9 7-14 17-9-7z" fill="var(--paper)"/>`;
const plant = `<path d="M164 155Q161 59 128 33M164 146Q172 100 228 63M165 151Q141 122 99 104"/><path fill="currentColor" d="M154 88Q94 87 100 16Q166 19 154 88M176 119Q149 47 252 38Q251 123 176 119M149 144Q73 162 69 87Q148 83 149 144"/><path stroke="var(--tint)" d="M151 85L113 35M147 141L86 98M177 116L235 53"/><path fill="var(--accent)" d="M114 143h102l-13 57h-76z"/><path stroke-width="9" d="M113 145h104"/>`;
const landscape = `<circle cx="210" cy="71" r="43" fill="var(--accent)"/><path d="M18 177L112 47L152 111L177 85L263 177Z" fill="var(--paper)"/><path d="M18 177L112 47L81 120L101 111L77 177Z" fill="currentColor"/><path d="M91 76L101 91L111 85L131 105L125 68M108 177L152 111M29 185H292M95 196H246"/><path d="M138 177Q246 72 298 177Z" fill="var(--tint)"/><path d="M202 177L241 137M222 177L255 142M243 177L268 149M263 177L281 158"/>`;
const scope = `<g stroke-dasharray="3 6" stroke-width="1.25"><ellipse cx="156" cy="103" rx="142" ry="56" transform="rotate(-24 156 103)"/></g>
<circle cx="62" cy="63" r="20" fill="var(--accent)"/><ellipse cx="62" cy="63" rx="34" ry="7" transform="rotate(-26 62 63)"/>
<path d="M100 201L153 112L159 113L111 201ZM219 201L164 112L157 113L209 201ZM154 112H163V198H154Z" fill="currentColor"/>
<g transform="rotate(-27 155 99)"><path d="M34 90H99V108H34Z" fill="var(--paper)"/><path d="M32 85H42V113H32ZM58 86H68V112H58Z" fill="currentColor"/>
<path d="M73 80H159V119H73Z" fill="var(--accent)"/><path d="M86 81V119M92 81V119"/>
<path d="M124 69H250V129H124Z" fill="var(--paper)"/><path d="M124 118H241V129H124Z" fill="currentColor"/>
<path d="M140 70V118M145 70V118M222 69V118"/><rect x="234" y="64" width="18" height="70" fill="var(--accent)"/><ellipse cx="252" cy="99" rx="11" ry="35" fill="currentColor"/><path stroke="var(--tint)" d="M253 73Q244 85 248 102"/>
${star(191, 94, 14)}</g><circle cx="157" cy="116" r="13" fill="var(--accent)"/><circle cx="157" cy="116" r="4" fill="currentColor"/>
<path d="M68 202H254" stroke-width="2"/>`;
export function art(motif) {
  if (motif === 'None') return '';
  return `<svg class="art" viewBox="0 0 320 220" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${{ Telescope: scope, Records: vinyl, Leaves: plant, Landscape: landscape }[motif]}${star(49, 158, 9) + star(119, 37, 10) + star(287, 86, 10) + star(265, 124, 5) + star(87, 22, 4)}</svg>`;
}
