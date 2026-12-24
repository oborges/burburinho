// The sample image for pin-on-image slides, drawn in code so the repository carries no third-party picture.
import { deflateSync } from "node:zlib";

export function floorPlanPng(): Buffer {
  const W = 1200, H = 750, px = Buffer.alloc(W * H * 3, 255);
  const fill = (x0: number, y0: number, x1: number, y1: number, c: number[]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.set(c, (y * W + x) * 3); };
  fill(0, 0, W, H, [246, 244, 238]);
  const rooms: [number, number, number, number, number[]][] = [
    [40, 40, 460, 330, [226, 236, 250]], [480, 40, 820, 330, [252, 232, 220]], [840, 40, 1160, 330, [228, 243, 228]],
    [40, 420, 380, 710, [250, 241, 210]], [400, 420, 820, 710, [236, 230, 250]], [840, 420, 1160, 710, [226, 236, 250]],
  ];
  for (const [x0, y0, x1, y1, c] of rooms) { fill(x0, y0, x1, y1, [70, 70, 90]); fill(x0 + 6, y0 + 6, x1 - 6, y1 - 6, c); }
  for (let r = 0; r < 3; r++) for (let d = 0; d < 4; d++) fill(80 + d * 95, 90 + r * 80, 150 + d * 95, 130 + r * 80, [180, 190, 210]); // desks
  fill(560, 120, 740, 250, [200, 170, 150]); // meeting table
  for (let d = 0; d < 3; d++) fill(880 + d * 95, 100, 940 + d * 95, 270, [170, 205, 170]); // sofas
  fill(440, 545, 780, 585, [190, 180, 220]); // kitchen counter
  fill(0, 350, W, 400, [232, 228, 218]); // corridor
  return png(W, H, px);
}

/** An image of any shape with black targets at the corners (10%, 90%) and the centre, to measure where pins land. */
export function targetPng(W: number, H: number): Buffer {
  const px = Buffer.alloc(W * H * 3, 232), r = Math.round(Math.min(W, H) * 0.03);
  for (const [x, y] of [[0.1, 0.1], [0.9, 0.1], [0.5, 0.5], [0.1, 0.9], [0.9, 0.9]]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) px.fill(40, ((Math.round(y * H) + dy) * W + Math.round(x * W) + dx) * 3, ((Math.round(y * H) + dy) * W + Math.round(x * W) + dx) * 3 + 3);
  return png(W, H, px);
}

function png(W: number, H: number, px: Buffer): Buffer {
  const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((W * 3 + 1) * H); for (let y = 0; y < H; y++) px.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
