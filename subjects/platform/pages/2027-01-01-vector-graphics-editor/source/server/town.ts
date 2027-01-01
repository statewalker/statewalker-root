export interface Area { id: number; rings: number[][][]; color: number }
/** A made-up town: streets, blocks and houses in them. */
export function town(size: number, side: number): Area[] {
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647), out: Area[] = [], cell = size / side; let id = 1;
  for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
    if ((i % 9 === 0) || (j % 7 === 0) || Math.hypot(i - side * 0.62, j - side * 0.4) < side * 0.045 || Math.abs(j - side * 0.7 - Math.sin(i / side * 9) * side * 0.06) < side * 0.018) continue;
    const a = (Math.sin(i / side * 5) + Math.cos(j / side * 4)) * 0.25, w = cell * (0.55 + r() * 0.35), h = cell * (0.5 + r() * 0.4), cx = (i + 0.5) * cell, cy = (j + 0.5) * cell, cut = r() < 0.4 ? 0.35 + r() * 0.3 : 0;
    const p = cut ? [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h * (cut - 0.5)], [w * (0.5 - cut), h * (cut - 0.5)], [w * (0.5 - cut), h / 2], [-w / 2, h / 2]] : [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    out.push({ id: id++, color: Math.floor(r() * r() * 5), rings: [p.map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)])] });
  }
  return out;
}
