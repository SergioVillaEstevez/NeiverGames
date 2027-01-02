/** Hand-cut angular alphabet. Every contour is a polygon so letters can be drawn, warped and shattered. */
export interface Glyph {
  w: number;
  c: number[][];
}

export interface PlacedLetter {
  ch: string;
  contours: [number, number][][];
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export const GLYPH_H = 140;

export const GLYPHS: Record<string, Glyph> = {
  A: { w: 106, c: [[32,0,74,0,106,140,70,140,66,116,40,116,36,140,0,140],[53,40,46,86,60,86]] },
  B: { w: 102, c: [[0,0,80,0,98,18,98,54,86,68,102,84,102,122,84,140,0,140],[36,30,36,54,58,54,64,48,64,36,58,30],[36,84,36,110,60,110,66,104,66,90,60,84]] },
  C: { w: 100, c: [[20,0,100,0,94,36,42,36,36,42,36,98,42,104,100,104,94,140,18,140,0,120,0,20]] },
  E: { w: 98, c: [[0,0,96,0,90,34,36,34,36,54,82,54,76,86,36,86,36,106,98,106,92,140,0,140]] },
  G: { w: 102, c: [[22,0,102,0,95,35,42,35,36,42,36,98,42,105,66,105,66,89,50,89,55,60,102,60,102,140,18,140,0,120,0,22]] },
  I: { w: 40, c: [[0,0,40,0,38,140,2,140]] },
  K: { w: 106, c: [[0,0,36,0,36,48,64,0,104,0,70,62,106,140,66,140,46,96,36,108,36,140,0,140]] },
  M: { w: 124, c: [[0,0,38,0,62,58,86,0,124,0,124,140,88,140,88,76,70,114,54,114,36,76,36,140,0,140]] },
  N: { w: 102, c: [[0,0,34,0,68,66,66,0,102,0,102,140,70,140,34,74,36,140,0,140]] },
  O: { w: 104, c: [[20,0,84,0,104,20,104,120,84,140,20,140,0,120,0,20],[36,34,36,106,68,106,68,34]] },
  P: { w: 102, c: [[0,0,80,0,102,22,102,70,82,92,36,92,36,140,0,140],[36,32,36,62,60,62,66,54,66,38,60,32]] },
  R: { w: 106, c: [[0,0,80,0,102,22,102,66,86,84,106,140,66,140,50,94,36,94,36,140,0,140],[36,32,36,64,60,64,66,56,66,40,60,32]] },
  S: { w: 100, c: [[18,0,98,0,92,34,38,34,38,52,84,52,100,68,100,122,82,140,0,140,6,106,64,106,64,88,18,88,0,70,0,18]] },
  T: { w: 104, c: [[0,0,104,0,98,36,70,36,70,140,34,140,34,36,0,36]] },
  U: { w: 102, c: [[0,0,36,0,36,104,66,104,66,0,102,0,102,120,82,140,20,140,0,120]] },
  V: { w: 106, c: [[0,0,37,0,53,82,69,0,106,0,72,140,34,140]] },
  Y: { w: 108, c: [[0,0,38,0,54,44,70,0,108,0,72,84,72,140,36,140,36,84]] },
  Z: { w: 100, c: [[0,0,100,0,100,34,48,106,100,106,96,140,0,140,0,106,52,34,4,34]] },
  '!': { w: 40, c: [[0,0,40,0,32,90,8,90],[4,104,4,140,36,140,36,104]] },
  '¡': { w: 40, c: [[4,0,36,0,36,36,4,36],[8,50,0,140,40,140,32,50]] },
};

/** Places a word between two curves so the row can bulge, lean or grow like a comic logo. */
export function placeWord(
  text: string,
  width: number,
  top: (u: number) => number,
  bottom: (u: number) => number,
  gap = 9,
): PlacedLetter[] {
  const glyphs = [...text].map((ch) => ({ ch, g: GLYPHS[ch] })).filter((item) => item.g);
  const total = glyphs.reduce((sum, item) => sum + item.g.w, 0) + gap * (glyphs.length - 1);
  const scale = width / total;
  let cursor = 0;

  return glyphs.map(({ ch, g }) => {
    const start = cursor;
    cursor += g.w + gap;
    const contours = g.c.map((flat) => {
      const points: [number, number][] = [];
      for (let i = 0; i < flat.length; i += 2) {
        const x = (start + flat[i]) * scale;
        const u = x / width;
        points.push([x, top(u) + (flat[i + 1] / GLYPH_H) * (bottom(u) - top(u))]);
      }
      return points;
    });
    const xs = contours.flat().map((p) => p[0]);
    const ys = contours.flat().map((p) => p[1]);
    return {
      ch,
      contours,
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      y0: Math.min(...ys),
      y1: Math.max(...ys),
    };
  });
}

const n = (value: number) => Math.round(value * 10) / 10;

export function facePath(contours: [number, number][][]): string {
  return contours.map((points) => 'M' + points.map((p) => `${n(p[0])} ${n(p[1])}`).join('L') + 'Z').join('');
}

/** Outline of the letter swept along (dx, dy): the side walls of the 3D block. */
export function bulkPath(contours: [number, number][][], dx: number, dy: number): string {
  let out = '';
  for (const points of contours) {
    for (let i = 0; i < points.length; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[(i + 1) % points.length];
      const quad: [number, number][] = [[ax, ay], [bx, by], [bx + dx, by + dy], [ax + dx, ay + dy]];
      let area = 0;
      quad.forEach((p, k) => {
        const q = quad[(k + 1) % 4];
        area += p[0] * q[1] - q[0] * p[1];
      });
      if (area < 0) quad.reverse();
      out += facePath([quad]);
    }
  }
  return out;
}
