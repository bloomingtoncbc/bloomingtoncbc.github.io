import type { FeatureCollection, Point } from 'geojson';
import maplibregl, { type ExpressionSpecification, type PointLike } from 'maplibre-gl';
import { isEbirdPointAt } from './ebirdLayers';
import { openPopupInView, popupMaxWidth } from './mapPopup';
import { type MicrohabitatDataset, type MicrohabitatSpot } from './microhabitats';
import {
	MICROHABITAT_KINDS,
	MICROHABITAT_MARKER_SIZE_PX,
	microhabitatMarkerImageId,
	microhabitatMarkerSvg,
} from './microhabitatMarkers';

export const MICROHABITAT_SOURCE_ID = 'mnbl-microhabitats';
export const MICROHABITAT_LAYER_ID = 'mnbl-microhabitats-symbol';

const MARKER_PIXEL_RATIO = 2;

function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	text?: string,
	className?: string,
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	if (text !== undefined) node.textContent = text;
	if (className) node.className = className;
	return node;
}

function accessBadgeClass(accessTier: string): string {
	return accessTier === 'special_access_coordinated' ? 'mh-badge mh-badge-special' : 'mh-badge mh-badge-public';
}

function buildSpotSummary(spot: MicrohabitatSpot): HTMLElement {
	const wrap = el('div', undefined, 'ebird-popup mh-popup');
	const badges = el('div', undefined, 'mh-badges');
	badges.append(
		el('span', spot.habitatLabel, 'mh-badge mh-badge-habitat'),
		el('span', spot.accessLabel, accessBadgeClass(spot.accessTier)),
	);
	wrap.append(badges, el('strong', `Area ${spot.area}: ${spot.name}`));
	if (spot.targets.length > 0) {
		const preview = spot.targets
			.slice(0, 3)
			.map((t) => t.species)
			.join(', ');
		const extra = spot.targets.length > 3 ? ` (+${spot.targets.length - 3} more)` : '';
		wrap.append(el('p', `Look for: ${preview}${extra}`));
	}
	return wrap;
}

function buildHoverPopupContent(spot: MicrohabitatSpot): HTMLElement {
	const wrap = buildSpotSummary(spot);
	wrap.append(el('p', 'Click for a link to the full details', 'mh-muted'));
	return wrap;
}

function buildClickPopupContent(spot: MicrohabitatSpot, showDetails: (spotId: string) => void): HTMLElement {
	const wrap = buildSpotSummary(spot);
	const detailsButton = el('button', 'Details in the scouting list', 'mh-popup-link');
	detailsButton.type = 'button';
	detailsButton.addEventListener('click', () => showDetails(spot.id));
	const footer = el('p');
	footer.append(detailsButton);
	wrap.append(footer);
	return wrap;
}

function toFeatureCollection(spots: readonly MicrohabitatSpot[]): FeatureCollection<Point> {
	return {
		type: 'FeatureCollection',
		features: spots.map((spot) => ({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: [spot.lng, spot.lat] },
			properties: {
				id: spot.id,
				area: spot.area,
				microhabitat: spot.microhabitat,
				accessTier: spot.accessTier,
			},
		})),
	};
}

export function isMicrohabitatPointAt(map: maplibregl.Map, point: PointLike): boolean {
	if (!map.getLayer(MICROHABITAT_LAYER_ID)) return false;
	return map.queryRenderedFeatures(point, { layers: [MICROHABITAT_LAYER_ID] }).length > 0;
}

export function setMicrohabitatLayerVisible(map: maplibregl.Map, isVisible: boolean): void {
	if (!map.getLayer(MICROHABITAT_LAYER_ID)) return;
	map.setLayoutProperty(MICROHABITAT_LAYER_ID, 'visibility', isVisible ? 'visible' : 'none');
}

export function filterMicrohabitatsByArea(map: maplibregl.Map, selectedArea: string): void {
	if (!map.getLayer(MICROHABITAT_LAYER_ID)) return;
	map.setFilter(
		MICROHABITAT_LAYER_ID,
		selectedArea === 'all' ? null : ['==', ['get', 'area'], selectedArea],
	);
}

async function decodeMarker(kind: string): Promise<HTMLImageElement> {
	const image = new Image();
	image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
		microhabitatMarkerSvg(kind, MICROHABITAT_MARKER_SIZE_PX * MARKER_PIXEL_RATIO),
	)}`;
	await image.decode();
	return image;
}

async function addMarkerImages(map: maplibregl.Map): Promise<void> {
	const kinds: readonly string[] = [...MICROHABITAT_KINDS, 'default'];
	const images = await Promise.all(kinds.map(decodeMarker));
	kinds.forEach((kind, index) => {
		const id = microhabitatMarkerImageId(kind);
		if (!map.hasImage(id)) {
			map.addImage(id, images[index], { pixelRatio: MARKER_PIXEL_RATIO });
		}
	});
}

function markerImageExpression(): ExpressionSpecification {
	return [
		'match',
		['get', 'microhabitat'],
		'groundwater_seep',
		microhabitatMarkerImageId('groundwater_seep'),
		'warm_water_outflow',
		microhabitatMarkerImageId('warm_water_outflow'),
		'conifer_grove',
		microhabitatMarkerImageId('conifer_grove'),
		'conifer_cemetery_roost',
		microhabitatMarkerImageId('conifer_cemetery_roost'),
		'south_facing_wooded_bluff',
		microhabitatMarkerImageId('south_facing_wooded_bluff'),
		'emergent_wetland',
		microhabitatMarkerImageId('emergent_wetland'),
		'open_grass_brush_edge',
		microhabitatMarkerImageId('open_grass_brush_edge'),
		'landfill_gull_staging',
		microhabitatMarkerImageId('landfill_gull_staging'),
		microhabitatMarkerImageId('default'),
	];
}

/**
 * Draws habitat-specific rounded-square icons with hover tooltips and short click popups.
 * @param showSpotDetails called with a spot id when someone asks for that spot's full details
 * @returns a function that closes the open spot popup, for when the list it links to changes
 */
export async function addMicrohabitatLayer(
	map: maplibregl.Map,
	dataset: MicrohabitatDataset,
	getSelectedArea: () => string,
	showSpotDetails: (spotId: string) => void,
): Promise<() => void> {
	await addMarkerImages(map);
	const byId = new Map(dataset.spots.map((s) => [s.id, s]));
	map.addSource(MICROHABITAT_SOURCE_ID, {
		type: 'geojson',
		data: toFeatureCollection(dataset.spots),
	});
	// Always place microhabitats strictly beneath eBird markers if eBird finished loading first.
	const beforeLayerId = map.getLayer('ebird-hotspots') ? 'ebird-hotspots' : undefined;
	map.addLayer(
		{
			id: MICROHABITAT_LAYER_ID,
			type: 'symbol',
			source: MICROHABITAT_SOURCE_ID,
			layout: {
				'icon-allow-overlap': true,
				'icon-ignore-placement': true,
				'icon-image': markerImageExpression(),
				'icon-size': ['interpolate', ['linear'], ['zoom'], 10.5, 0.55, 13, 1],
			},
		},
		beforeLayerId,
	);
	filterMicrohabitatsByArea(map, getSelectedArea());

	const hoverPopup = new maplibregl.Popup({
		offset: 10,
		closeButton: false,
		closeOnClick: false,
		maxWidth: popupMaxWidth('18rem'),
	});
	let activePopup: maplibregl.Popup | null = null;
	let activeSpotId: string | null = null;

	map.on('mousemove', MICROHABITAT_LAYER_ID, (event) => {
		if (isEbirdPointAt(map, event.point)) {
			hoverPopup.remove();
			return;
		}
		const id = event.features?.[0]?.properties?.id;
		const spot = typeof id === 'string' ? byId.get(id) : undefined;
		if (!spot || (activePopup?.isOpen() && activeSpotId === spot.id)) {
			hoverPopup.remove();
			return;
		}
		hoverPopup.setLngLat([spot.lng, spot.lat]).setDOMContent(buildHoverPopupContent(spot)).addTo(map);
	});

	map.on('mouseleave', MICROHABITAT_LAYER_ID, () => {
		hoverPopup.remove();
	});

	map.on('click', MICROHABITAT_LAYER_ID, (event) => {
		if (isEbirdPointAt(map, event.point)) return;
		const id = event.features?.[0]?.properties?.id;
		const spot = typeof id === 'string' ? byId.get(id) : undefined;
		if (!spot) return;
		hoverPopup.remove();
		activePopup?.remove();
		activeSpotId = spot.id;
		activePopup = new maplibregl.Popup({ maxWidth: popupMaxWidth('18rem') })
			.setLngLat([spot.lng, spot.lat])
			.setDOMContent(buildClickPopupContent(spot, showSpotDetails));
		openPopupInView(map, activePopup);
		activePopup.on('close', () => {
			if (activeSpotId === spot.id) activeSpotId = null;
		});
	});
	return () => activePopup?.remove();
}
