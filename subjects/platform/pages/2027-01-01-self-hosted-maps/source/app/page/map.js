import { Map, NavigationControl, addProtocol, setWorkerUrl } from "maplibre-gl"; import { layers, namedFlavor } from "@protomaps/basemaps";
setWorkerUrl(location.origin + "/worker.mjs"); const at = location.origin;
const map = window.map = new Map({ container: "map", center: [2.3515, 48.8565], zoom: 13.6, maxZoom: 18, attributionControl: { compact: false }, style: { version: 8, glyphs: at + "/assets/fonts/{fontstack}/{range}.pbf", sprite: at + "/assets/sprites/v4/light",
  sources: { base: { type: "vector", tiles: [at + "/tiles/idf/{z}/{x}/{y}"], maxzoom: 14, attribution: "© OpenStreetMap contributors · Protomaps" }, mine: { type: "vector", tiles: [at + "/data/{z}/{x}/{y}?v=1"], minzoom: 8, maxzoom: 16 } },
  layers: [...layers("base", namedFlavor("light"), { lang: "fr" }), { id: "mine", type: "fill", source: "mine", "source-layer": "mine", paint: { "fill-color": ["match", ["get", "kind"], 0, "#e4572e", 1, "#2e86ab", 2, "#6a4c93", 3, "#1b998b", "#f2a541"], "fill-opacity": 0.8 } }] } });
map.addControl(new NavigationControl()); map.on("idle", () => (window.ready = true)); map.on("error", (e) => console.log("map error", e.error?.message));
