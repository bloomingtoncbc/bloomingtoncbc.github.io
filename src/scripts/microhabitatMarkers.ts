import { MICROHABITAT_COLORS } from './microhabitats.ts';

const DROPLET_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 3.2L6.8 9.2a7 7 0 1 0 10.4 0L12 3.2z"/>
</svg>`;

const WAVES_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M2.5 7.5c1.8-1.4 3.7-1.4 5.5 0s3.7 1.4 5.5 0 3.7-1.4 5.5 0"/>
  <path d="M2.5 12.5c1.8-1.4 3.7-1.4 5.5 0s3.7 1.4 5.5 0 3.7-1.4 5.5 0"/>
  <path d="M2.5 17.5c1.8-1.4 3.7-1.4 5.5 0s3.7 1.4 5.5 0 3.7-1.4 5.5 0"/>
</svg>`;

const PINE_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 3L7 10h2.8L5.8 16.5h12.4L14.2 10H17L12 3z"/>
  <path d="M12 16.5V21"/>
</svg>`;

const MOON_ROOST_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M19.5 14.2A7.5 7.5 0 0 1 9.8 4.5a7.5 7.5 0 1 0 9.7 9.7z"/>
</svg>`;

const BLUFF_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M3 19l6.5-11 4.2 6.8 2.3-3.3L21 19H3z"/>
</svg>`;

const WETLAND_REEDS_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M3 19h18"/>
  <path d="M8 19V8.5"/>
  <path d="M12 19V5"/>
  <path d="M16 19v-9"/>
  <path d="M8 14.5l-3-3"/>
  <path d="M16 14.5l3-3"/>
</svg>`;

const SPROUT_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 20V10"/>
  <path d="M12 13c0-4.2 3.2-7.5 7.5-7.5 0 4.2-3.2 7.5-7.5 7.5"/>
  <path d="M12 15.5c0-3.5-2.8-6.3-6.5-6.3 0 3.5 2.8 6.3 6.5 6.3"/>
</svg>`;

const LAYERS_SVG = `
<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 4.5l8.5 4.2-8.5 4.3-8.5-4.3L12 4.5z"/>
  <path d="M3.5 13l8.5 4.2 8.5-4.2"/>
  <path d="M3.5 17.2l8.5 4.3 8.5-4.3"/>
</svg>`;

export const MICROHABITAT_KINDS = [
	'groundwater_seep',
	'warm_water_outflow',
	'conifer_grove',
	'conifer_cemetery_roost',
	'south_facing_wooded_bluff',
	'emergent_wetland',
	'open_grass_brush_edge',
	'landfill_gull_staging',
] as const;

export type MicrohabitatKind = (typeof MICROHABITAT_KINDS)[number];

export interface MicrohabitatMarkerInfo {
	readonly kind: MicrohabitatKind;
	readonly label: string;
	readonly color: string;
	readonly iconSvg: string;
}

export const MICROHABITAT_MARKER_LIST: readonly MicrohabitatMarkerInfo[] = [
	{
		kind: 'groundwater_seep',
		label: 'Groundwater seep',
		color: MICROHABITAT_COLORS.groundwater_seep,
		iconSvg: DROPLET_SVG,
	},
	{
		kind: 'warm_water_outflow',
		label: 'Warm-water outflow',
		color: MICROHABITAT_COLORS.warm_water_outflow,
		iconSvg: WAVES_SVG,
	},
	{
		kind: 'conifer_grove',
		label: 'Conifer grove',
		color: MICROHABITAT_COLORS.conifer_grove,
		iconSvg: PINE_SVG,
	},
	{
		kind: 'conifer_cemetery_roost',
		label: 'Cemetery conifer roost',
		color: MICROHABITAT_COLORS.conifer_cemetery_roost,
		iconSvg: MOON_ROOST_SVG,
	},
	{
		kind: 'south_facing_wooded_bluff',
		label: 'South-facing bluff',
		color: MICROHABITAT_COLORS.south_facing_wooded_bluff,
		iconSvg: BLUFF_SVG,
	},
	{
		kind: 'emergent_wetland',
		label: 'Emergent wetland',
		color: MICROHABITAT_COLORS.emergent_wetland,
		iconSvg: WETLAND_REEDS_SVG,
	},
	{
		kind: 'open_grass_brush_edge',
		label: 'Grass / brush edge',
		color: MICROHABITAT_COLORS.open_grass_brush_edge,
		iconSvg: SPROUT_SVG,
	},
	{
		kind: 'landfill_gull_staging',
		label: 'Landfill gull staging',
		color: MICROHABITAT_COLORS.landfill_gull_staging,
		iconSvg: LAYERS_SVG,
	},
];

const MARKER_BY_KIND = new Map<string, MicrohabitatMarkerInfo>(
	MICROHABITAT_MARKER_LIST.map((item) => [item.kind, item]),
);

export const MICROHABITAT_MARKER_SIZE_PX = 26;

export function microhabitatMarkerImageId(kind: string): string {
	return `mh-marker-${MARKER_BY_KIND.has(kind) ? kind : 'default'}`;
}

/**
 * @param kind microhabitat type slug (falls back to slate pine badge for unknown kinds)
 * @param sizePx rendered width and height in CSS pixels
 * @returns a rounded-square badge with a white border and white habitat icon centered inside
 */
export function microhabitatMarkerSvg(kind: string, sizePx: number): string {
	const info = MARKER_BY_KIND.get(kind);
	const color = info?.color ?? '#334155';
	const icon = info?.iconSvg ?? PINE_SVG;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MICROHABITAT_MARKER_SIZE_PX} ${MICROHABITAT_MARKER_SIZE_PX}" width="${sizePx}" height="${sizePx}" aria-hidden="true">
<rect x="1.5" y="1.5" width="23" height="23" rx="6" ry="6" fill="${color}" stroke="#ffffff" stroke-width="2"/>
<g transform="translate(5 5)" color="#ffffff">${icon}</g>
</svg>`;
}
