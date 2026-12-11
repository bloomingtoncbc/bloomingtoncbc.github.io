// BIRD_SVG is Lucide's "bird" icon (https://lucide.dev), ISC License, Copyright (c) Lucide Contributors 2022.
// Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby
// granted, provided that the above copyright notice and this permission notice appear in all copies.

const BINOCULARS_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <circle cx="6.5" cy="15.5" r="3.5"/>
  <circle cx="17.5" cy="15.5" r="3.5"/>
  <path d="M10 15.5h4"/>
  <path d="M4.2 13L6 6.5A2 2 0 0 1 7.9 5H10v7"/>
  <path d="M19.8 13L18 6.5A2 2 0 0 0 16.1 5H14v7"/>
</svg>`;

const BIRD_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M16 7h.01"/>
  <path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20"/>
  <path d="m20 7 2 .5-2 .5"/>
  <path d="M10 18v3"/>
  <path d="M14 17.75V21"/>
  <path d="M7 18a6 6 0 0 0 3.84-10.61"/>
</svg>`;

export const EBIRD_COLORS = {
	hotspots: '#059669',
	sightings: '#d97706',
	notable: '#dc2626',
} as const;

export type EbirdMarkerKind = keyof typeof EBIRD_COLORS;

const MARKER_ICONS: Readonly<Record<EbirdMarkerKind, string>> = {
	hotspots: BINOCULARS_SVG,
	sightings: BIRD_SVG,
	notable: BIRD_SVG,
};

/** The marker's width in CSS pixels at full size. */
export const MARKER_SIZE_PX = 30;

/**
 * @param sizePx the rendered width and height; the 30-unit drawing scales to it
 * @returns a round marker with a 2-unit white border and the kind's white 16-unit icon centered on its color
 */
export function markerSvg(kind: EbirdMarkerKind, sizePx: number): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARKER_SIZE_PX} ${MARKER_SIZE_PX}" width="${sizePx}" height="${sizePx}" aria-hidden="true">
<circle cx="15" cy="15" r="14" fill="${EBIRD_COLORS[kind]}" stroke="#ffffff" stroke-width="2"/>
<g transform="translate(7 7)" color="#ffffff">${MARKER_ICONS[kind]}</g>
</svg>`;
}
