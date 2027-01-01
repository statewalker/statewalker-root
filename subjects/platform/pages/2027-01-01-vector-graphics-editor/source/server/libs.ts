// Every library the server half uses, run once inside a Durable Object.
import "./widths.js";
import { DurableObject } from "cloudflare:workers";
import earcut from "earcut"; import simplify from "simplify-js"; import { union, inflatePaths, FillRule, JoinType, EndType } from "clipper2-ts"; import Delaunator from "delaunator"; import RBush from "rbush"; import Flatbush from "flatbush"; import polylabel from "polylabel"; import concaveman from "concaveman";
import { clipPolygon } from "lineclip"; import { GeoJSONVT } from "@maplibre/geojson-vt"; import { fromGeojsonVt } from "@maplibre/vt-pbf"; import { VectorTile } from "@mapbox/vector-tile"; import { PbfReader } from "pbf"; import getStroke from "perfect-freehand"; import { getArrow } from "perfect-arrows"; import { generateKeyBetween } from "fractional-indexing"; import { layoutWithLines, prepareWithSegments } from "@chenglou/pretext";
import paper from "paper/dist/paper-core.js";
const sq = (a: number, b: number) => [[a, a], [b, a], [b, b], [a, b]], P = (r: number[][]) => r.map(([x, y]) => ({ x, y }));
const all: Record<string, () => unknown> = {
  earcut: () => earcut([0, 0, 9, 0, 9, 9, 0, 9]).length === 6, "simplify-js": () => simplify(P([[0, 0], [5, 0.01], [9, 0]]), 1).length === 2,
  "clipper2-ts union": () => union([P(sq(0, 10)), P(sq(5, 15))], [], FillRule.NonZero)[0].length === 8, "clipper2-ts offset": () => inflatePaths([P(sq(0, 100))], 10, JoinType.Miter, EndType.Polygon)[0].some((p: any) => p.x === -10),
  delaunator: () => Delaunator.from(sq(0, 9) as any).triangles.length === 6, rbush: () => new RBush().load([{ minX: 0, minY: 0, maxX: 1, maxY: 1 }]).search({ minX: 0, minY: 0, maxX: 2, maxY: 2 }).length === 1, flatbush: () => { const f = new Flatbush(1); f.add(0, 0, 1, 1); f.finish(); return f.search(0, 0, 2, 2).length === 1; },
  polylabel: () => polylabel([sq(0, 10)] as any, 1)[0] === 5, concaveman: () => concaveman([...sq(0, 9), [4, 4]] as any).length >= 5, lineclip: () => clipPolygon(sq(0, 10) as any, [0, 0, 5, 5]).length === 4,
  "geojson-vt, vt-pbf, vector-tile, pbf": () => { const t = new GeoJSONVT({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...sq(0.1, 0.9), [0.1, 0.1]]] } }] } as any, { coordinates: "unitSquare", wrap: false } as any).getTile(0, 0, 0)!; return new VectorTile(new PbfReader(fromGeojsonVt({ a: t } as any, { version: 2, extent: 4096 } as any))).layers.a.length === 1; },
  "perfect-freehand": () => getStroke([[0, 0], [10, 10], [30, 5]]).length > 5, "perfect-arrows": () => getArrow(0, 0, 100, 50).length > 5, "fractional-indexing": () => generateKeyBetween(null, null) === "a0", "pretext with recorded widths": () => layoutWithLines(prepareWithSegments("The bench stands under the sill", "400 16px Geist"), 120, 20).lines.length === 3,
  "Paper.js, curves kept": () => { const s = new paper.PaperScope(); s.setup(new s.Size(10, 10)); const r = (new s.Path.Circle(new s.Point(0, 0), 50) as any).subtract(new s.Path.Rectangle(new s.Point(0, -20), new s.Point(99, 20)), { insert: false }); return /c/i.test(r.pathData) && r.pathData.length < 400; },
};
export class D extends DurableObject { fetch() { return Response.json(Object.fromEntries(Object.entries(all).map(([k, f]) => { try { return [k, f()]; } catch (e: any) { return [k, e.message]; } }))); } }
export default { fetch: (r: Request, e: any) => e.D.get(e.D.idFromName("a")).fetch(r) };
