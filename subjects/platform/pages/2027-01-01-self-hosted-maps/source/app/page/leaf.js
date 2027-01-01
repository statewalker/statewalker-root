import * as L from "leaflet"; window.L = L; import { leafletLayer } from "protomaps-leaflet";
const map = L.map("map", { preferCanvas: true }).setView([48.8565, 2.3515], 13);
leafletLayer({ url: location.origin + "/tiles/idf/{z}/{x}/{y}", flavor: "light", lang: "fr", maxDataZoom: 14, attribution: "© OpenStreetMap contributors · Protomaps" }).addTo(map); window.ready = true;
