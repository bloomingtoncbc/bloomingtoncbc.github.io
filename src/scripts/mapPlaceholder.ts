import circleAreas from '../data/circle-areas.json' with { type: 'json' };

type Ring = readonly (readonly number[])[];

function mercatorY(latDeg: number): number {
	const rad = (latDeg * Math.PI) / 180;
	return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

function centroid(ring: Ring): [number, number] {
	let twiceArea = 0;
	let x = 0;
	let y = 0;
	for (let i = 0; i < ring.length - 1; i += 1) {
		const [x0, y0] = ring[i];
		const [x1, y1] = ring[i + 1];
		const cross = x0 * y1 - x1 * y0;
		twiceArea += cross;
		x += (x0 + x1) * cross;
		y += (y0 + y1) * cross;
	}
	return [x / (3 * twiceArea), y / (3 * twiceArea)];
}

export interface PlaceholderShape {
	readonly kind: string;
	readonly area?: string;
	readonly color: string;
	readonly points: string;
	readonly labelX?: number;
	readonly labelY?: number;
}

export interface MapPlaceholderData {
	readonly width: number;
	readonly height: number;
	readonly shapes: readonly PlaceholderShape[];
}

/** Projects circle-areas.json into a lightweight SVG preview matching MapLibre's initial circle view. */
export function buildMapPlaceholderData(width = 760, height = 680, padding = 24): MapPlaceholderData {
	const outer = circleAreas.features.find((f) => f.properties.kind === 'circle');
	if (!outer) return { width, height, shapes: [] };

	const outerRing = outer.geometry.coordinates[0] as Ring;
	const xs = outerRing.map(([lng]) => (lng * Math.PI) / 180);
	const ys = outerRing.map(([, lat]) => mercatorY(lat));
	const minX = Math.min(...xs);
	const maxX = Math.max(...xs);
	const minY = Math.min(...ys);
	const maxY = Math.max(...ys);

	const spanX = maxX - minX;
	const spanY = maxY - minY;
	const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY);
	const offsetX = (width - spanX * scale) / 2;
	const offsetY = (height - spanY * scale) / 2;

	const project = (lng: number, lat: number): [number, number] => [
		offsetX + ((lng * Math.PI) / 180 - minX) * scale,
		offsetY + (maxY - mercatorY(lat)) * scale,
	];

	const shapes: PlaceholderShape[] = [];
	for (const feature of circleAreas.features) {
		const ring = feature.geometry.coordinates[0] as Ring | undefined;
		if (!ring) continue;
		const points = ring
			.map(([lng, lat]) => {
				const [px, py] = project(lng, lat);
				return `${px.toFixed(1)},${py.toFixed(1)}`;
			})
			.join(' ');
		const kind = feature.properties.kind;
		const area = typeof feature.properties.area === 'string' ? feature.properties.area : undefined;
		const color = typeof feature.properties.color === 'string' ? feature.properties.color : '#64748b';
		if (kind === 'area' && area) {
			const [clng, clat] = centroid(ring);
			const [labelX, labelY] = project(clng, clat);
			shapes.push({ kind, area, color, points, labelX: Number(labelX.toFixed(1)), labelY: Number(labelY.toFixed(1)) });
		} else {
			shapes.push({ kind, color, points });
		}
	}

	return { width, height, shapes };
}
