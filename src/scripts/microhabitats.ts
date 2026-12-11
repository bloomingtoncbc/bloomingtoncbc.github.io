import circleAreas from '../data/circle-areas.json' with { type: 'json' };

export interface MicrohabitatTarget {
	readonly species: string;
	readonly tier: string;
	readonly weatherFit: string;
	readonly effortFit: string;
	readonly tactic: string;
	readonly owlWindow: string;
}

export interface MicrohabitatSpot {
	readonly id: string;
	readonly area: string;
	readonly name: string;
	readonly microhabitat: string;
	readonly habitatLabel: string;
	readonly accessTier: string;
	readonly accessLabel: string;
	readonly accessNote: string;
	readonly detail: string;
	readonly lat: number;
	readonly lng: number;
	readonly weatherSummary: string;
	readonly targets: readonly MicrohabitatTarget[];
}

export interface AreaHabitatStats {
	readonly totalAcres: number;
	readonly naturalAcres: number;
	readonly developedPct: number;
}

export interface MicrohabitatDataset {
	readonly circleCode: string;
	readonly circleName: string;
	readonly forecastLabel: string;
	readonly attribution: string;
	readonly areaStats?: Readonly<Record<string, AreaHabitatStats>>;
	readonly spots: readonly MicrohabitatSpot[];
}

interface CompactMicrohabitatSpot {
	readonly id: string;
	readonly area: string;
	readonly name: string;
	readonly microhabitat: string;
	readonly habitatLabel: string;
	readonly accessTier: string;
	readonly accessLabel: string;
	readonly an?: number;
	readonly accessNote?: string;
	readonly detail: string;
	readonly lat: number;
	readonly lng: number;
	readonly w?: number;
	readonly weatherSummary?: string;
	readonly t?: readonly number[];
	readonly targets?: readonly MicrohabitatTarget[];
}

interface RawMicrohabitatDataset {
	readonly circleCode: string;
	readonly circleName: string;
	readonly forecastLabel: string;
	readonly attribution: string;
	readonly areaStats?: Readonly<Record<string, AreaHabitatStats>>;
	readonly targets?: readonly MicrohabitatTarget[];
	readonly weatherSummaries?: readonly string[];
	readonly accessNotes?: readonly string[];
	readonly spots: readonly CompactMicrohabitatSpot[];
}

export function hydrateMicrohabitatDataset(raw: RawMicrohabitatDataset): MicrohabitatDataset {
	const targetCatalog = raw.targets ?? [];
	const weatherCatalog = raw.weatherSummaries ?? [];
	const noteCatalog = raw.accessNotes ?? [];
	return {
		circleCode: raw.circleCode,
		circleName: raw.circleName,
		forecastLabel: raw.forecastLabel,
		attribution: raw.attribution,
		areaStats: raw.areaStats,
		spots: raw.spots.map((s) => ({
			id: s.id,
			area: s.area,
			name: s.name,
			microhabitat: s.microhabitat,
			habitatLabel: s.habitatLabel,
			accessTier: s.accessTier,
			accessLabel: s.accessLabel,
			accessNote: s.accessNote ?? (s.an !== undefined ? (noteCatalog[s.an] ?? '') : ''),
			detail: s.detail,
			lat: s.lat,
			lng: s.lng,
			weatherSummary: s.weatherSummary ?? (s.w !== undefined ? (weatherCatalog[s.w] ?? '') : ''),
			targets:
				s.targets ??
				(s.t ?? [])
					.map((idx) => targetCatalog[idx])
					.filter((item): item is MicrohabitatTarget => item !== undefined),
		})),
	};
}

export async function fetchMicrohabitatDataset(
	url = '/data/mnbl-microhabitats.json',
): Promise<MicrohabitatDataset | undefined> {
	try {
		const res = await fetch(url);
		if (!res.ok) return undefined;
		return hydrateMicrohabitatDataset((await res.json()) as RawMicrohabitatDataset);
	} catch (error) {
		console.warn('microhabitats: could not load dataset', error);
		return undefined;
	}
}

export const MICROHABITAT_COLORS: Readonly<Record<string, string>> = {
	groundwater_seep: '#0284c7',
	south_facing_wooded_bluff: '#ea580c',
	conifer_grove: '#15803d',
	conifer_cemetery_roost: '#7c3aed',
	warm_water_outflow: '#dc2626',
	landfill_gull_staging: '#991b1b',
	emergent_wetland: '#0d9488',
	open_grass_brush_edge: '#ca8a04',
};

type Ring = readonly (readonly number[])[];

interface AreaPoly {
	readonly area: string;
	readonly ring: Ring;
	readonly minLng: number;
	readonly maxLng: number;
	readonly minLat: number;
	readonly maxLat: number;
}

function toAreaPoly(area: string, ring: Ring): AreaPoly {
	let minLng = Infinity;
	let maxLng = -Infinity;
	let minLat = Infinity;
	let maxLat = -Infinity;
	for (const [lng, lat] of ring) {
		if (lng < minLng) minLng = lng;
		if (lng > maxLng) maxLng = lng;
		if (lat < minLat) minLat = lat;
		if (lat > maxLat) maxLat = lat;
	}
	return { area, ring, minLng, maxLng, minLat, maxLat };
}

function pointInRing(lng: number, lat: number, ring: Ring): boolean {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		const crosses = yi > lat !== yj > lat;
		if (crosses && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
			inside = !inside;
		}
	}
	return inside;
}

function insidePoly(lng: number, lat: number, poly: AreaPoly): boolean {
	if (lng < poly.minLng || lng > poly.maxLng || lat < poly.minLat || lat > poly.maxLat) return false;
	return pointInRing(lng, lat, poly.ring);
}

const exclusionPolys: AreaPoly[] = [];
const areaPolys: AreaPoly[] = [];
for (const feature of circleAreas.features) {
	const kind = feature.properties.kind;
	const ring = feature.geometry.coordinates[0] as Ring | undefined;
	if (!ring) continue;
	if (kind === 'not-counted') {
		exclusionPolys.push(toAreaPoly('not-counted', ring));
	} else if (kind === 'area' && typeof feature.properties.area === 'string') {
		areaPolys.push(toAreaPoly(feature.properties.area, ring));
	}
}

/** @returns the Bloomington area number ("1".."24") containing (lng, lat), or null if outside or in the St. Paul wedge */
export function findAreaForPoint(lng: number, lat: number): string | null {
	if (exclusionPolys.some((poly) => insidePoly(lng, lat, poly))) return null;
	for (const poly of areaPolys) {
		if (insidePoly(lng, lat, poly)) return poly.area;
	}
	return null;
}

export interface HabitatCount {
	readonly microhabitat: string;
	readonly label: string;
	readonly count: number;
}

export interface AreaScoutingSummary {
	readonly area: string;
	readonly spots: readonly MicrohabitatSpot[];
	readonly habitatCounts: readonly HabitatCount[];
	readonly unusualTargets: readonly MicrohabitatTarget[];
	readonly owlTargets: readonly MicrohabitatTarget[];
	readonly specialAccessNotes: readonly string[];
}

export function isResidentialHeavyArea(
	area: string,
	stats: AreaHabitatStats | undefined,
	spotCount: number,
): boolean {
	// Area 19 is MSP Airport (MAC escort), not residential neighborhoods.
	if (area === '19' || !stats) return false;
	return stats.developedPct >= 65 || (stats.developedPct >= 55 && spotCount < 10);
}

export function summarizeAreaScouting(area: string, spots: readonly MicrohabitatSpot[]): AreaScoutingSummary {
	const filtered = area === 'all' ? spots : spots.filter((s) => s.area === area);
	const habMap = new Map<string, { label: string; count: number }>();
	const unusualMap = new Map<string, MicrohabitatTarget>();
	const owlMap = new Map<string, MicrohabitatTarget>();
	const specialNotes = new Set<string>();

	for (const spot of filtered) {
		const prev = habMap.get(spot.microhabitat);
		habMap.set(spot.microhabitat, { label: spot.habitatLabel, count: (prev?.count ?? 0) + 1 });
		if (spot.accessTier === 'special_access_coordinated' && spot.accessNote) {
			specialNotes.add(spot.accessNote);
		}
		for (const t of spot.targets) {
			if (t.tier === 'owl_guide') {
				if (!owlMap.has(t.species)) owlMap.set(t.species, t);
			} else if (!unusualMap.has(t.species)) {
				unusualMap.set(t.species, t);
			}
		}
	}

	const habitatCounts: HabitatCount[] = [...habMap.entries()]
		.map(([microhabitat, info]) => ({ microhabitat, label: info.label, count: info.count }))
		.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

	return {
		area,
		spots: filtered,
		habitatCounts,
		unusualTargets: [...unusualMap.values()],
		owlTargets: [...owlMap.values()],
		specialAccessNotes: [...specialNotes],
	};
}
