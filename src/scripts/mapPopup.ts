import type maplibregl from 'maplibre-gl';

const POPUP_EDGE_MARGIN_PX = 8;

export interface Box {
	readonly left: number;
	readonly top: number;
	readonly right: number;
	readonly bottom: number;
}

/** @returns a popup max-width that never exceeds the map, since the popup is positioned inside the map container */
export function popupMaxWidth(preferred: string): string {
	return `min(${preferred}, calc(100% - ${2 * POPUP_EDGE_MARGIN_PX}px))`;
}

function axisOverflow(start: number, end: number, min: number, max: number, margin: number): number {
	if (start < min + margin) return start - (min + margin);
	if (end > max - margin) return end - (max - margin);
	return 0;
}

/**
 * When `inner` is larger than `outer`, the left and top edges win, so a popup's title stays in view.
 * @returns the [x, y] offset to pan the map by so `inner` sits inside `outer` with `margin` to spare
 */
export function overflowOffset(inner: Box, outer: Box, margin: number): [number, number] {
	return [
		axisOverflow(inner.left, inner.right, outer.left, outer.right, margin),
		axisOverflow(inner.top, inner.bottom, outer.top, outer.bottom, margin),
	];
}

/**
 * Adds the popup, then pans the map when the popup crosses the map edge, where the map clips it.
 * Panning keeps MapLibre's chosen anchor, so one pan is enough.
 */
export function openPopupInView(map: maplibregl.Map, popup: maplibregl.Popup): void {
	popup.addTo(map);
	const [dx, dy] = overflowOffset(
		popup.getElement().getBoundingClientRect(),
		map.getContainer().getBoundingClientRect(),
		POPUP_EDGE_MARGIN_PX,
	);
	if (dx !== 0 || dy !== 0) map.panBy([dx, dy]);
}
