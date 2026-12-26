// Map settings shared by the lazily loaded map, its placeholder and the tests. No Leaflet import here.
export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
export const MAP_ZOOM = 13;
/** Class of the map container; map.css styles it (and what is inside) in the dark theme only. */
export const MAP_CLASS = "site-map";
/** Class Leaflet puts on the marker's SVG path; map.css colors it with the map tokens in the dark theme. */
export const MARKER_CLASS = "site-map-marker";
/** Size and frame shared by the map and its placeholder, so nothing moves when the map arrives (AC-8.76). */
export const MAP_BOX_CLASS = `${MAP_CLASS} h-64 w-full rounded-md border`;
