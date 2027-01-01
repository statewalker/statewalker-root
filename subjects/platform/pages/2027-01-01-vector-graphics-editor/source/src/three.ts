// The same objects in space: each filled shape raised by its height. Another renderer of the same kinds.
import { AmbientLight, Color, DirectionalLight, ExtrudeGeometry, Group, Mesh, MeshLambertMaterial, PerspectiveCamera, Path, Raycaster, Scene as Space, Shape, Vector2, WebGLRenderer, EdgesGeometry, LineSegments, LineBasicMaterial } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { at, type Box, type Point } from "./matrix.js";
import { flat, inside, kindOf } from "./kinds.js";
import type { Scene } from "./scene.js";
export function showSpace(host: HTMLElement, scene: Scene, b: Box, select: (id?: string) => void) {
  const r = new WebGLRenderer({ antialias: true, alpha: true }), space = new Space(), cam = new PerspectiveCamera(35, 1, 1, 1e5), all = new Group(), s = Math.max(b.w, b.h); r.setPixelRatio(devicePixelRatio); host.append(r.domElement);
  cam.up.set(0, 0, 1); cam.position.set(-s * 0.35, -s * 1.35, s * 1.05); const controls = new OrbitControls(cam, r.domElement); controls.maxPolarAngle = Math.PI / 2 - 0.05; controls.update(); space.add(new AmbientLight(0xffffff, 1.7)); const sun = new DirectionalLight(0xffffff, 2.2); sun.position.set(-s, -s * 0.6, s * 1.6); space.add(sun, all);
  let chosen: readonly string[] = [];
  const draw = () => {
    all.clear();
    for (const n of scene.under(null)) {
      if (scene.is("hidden", n) || kindOf(n).holds || !n.style?.fill || n.style.fill === "none" || kindOf(n).text || n.kind === "arrow") continue;
      const m = scene.world(n), rings = flat(kindOf(n).draw(n, scene).ops, 10).map((q) => q.map((p) => at(m, p.x, p.y))).filter((q) => q.length > 2), v = (p: Point) => new Vector2(p.x - b.x - b.w / 2, b.y + b.h / 2 - p.y), outer = rings.filter((q, i) => rings.filter((o, j) => j !== i && inside([o], q[0])).length % 2 === 0);
      const shapes = outer.map((o) => { const sh = new Shape(o.map(v)); sh.holes.push(...rings.filter((q) => q !== o && !outer.includes(q) && inside([o], q[0])).map((q) => new Path(q.map(v)))); return sh; });
      const g = new ExtrudeGeometry(shapes, { depth: Math.max(0.5, n.props.height ?? 1), bevelEnabled: false }), mesh = new Mesh(g, new MeshLambertMaterial({ color: new Color(chosen.includes(n.id) ? "#ff4f00" : n.style.fill) })); mesh.position.z = n.props.base ?? 0; mesh.userData.id = n.id; mesh.add(new LineSegments(new EdgesGeometry(g, 30), new LineBasicMaterial({ color: 0x26282c, transparent: true, opacity: 0.35 }))); all.add(mesh);
    }
    paint();
  };
  const paint = () => { const w = host.clientWidth, h = host.clientHeight; r.setSize(w, h); cam.aspect = w / h; const fit = Math.max(1, 1.25 / cam.aspect); cam.zoom = 1 / fit; cam.updateProjectionMatrix(); r.render(space, cam); };
  controls.addEventListener("change", paint); const ro = new ResizeObserver(paint); ro.observe(host);
  let down = { x: 0, y: 0 }; r.domElement.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
  r.domElement.addEventListener("pointerup", (e) => { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4) return; const q = r.domElement.getBoundingClientRect(), ray = new Raycaster(); ray.setFromCamera(new Vector2(((e.clientX - q.x) / q.width) * 2 - 1, 1 - ((e.clientY - q.y) / q.height) * 2), cam); select(ray.intersectObjects(all.children, false)[0]?.object.userData.id); });
  const l = () => draw(); scene.listeners.add(l); draw();
  return { chosen(ids: readonly string[]) { const on = ids.flatMap((i) => [i, ...[...scene.under(i)].map((n) => n.id)]); if (on.join() !== chosen.join()) { chosen = on; draw(); } }, stop() { scene.listeners.delete(l); ro.disconnect(); controls.dispose(); r.dispose(); r.domElement.remove(); } };
}
