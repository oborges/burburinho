// Pixel comparison of two PNG folders with node:zlib only (IMPLEMENTATION-PLAN.md §8). No dependencies.
// Usage: node design/tools/pngdiff.ts <beforeDir> <afterDir> [tolerance=0.001]
// Prints one line per file pair and exits 1 if any pair differs by more than `tolerance` (share of pixels).
import { readFileSync, readdirSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { join } from "node:path";

export interface Image { width: number; height: number; data: Uint8Array } // RGBA

export function decodePNG(buf: Buffer): Image {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let off = 8, width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
  const idat: Buffer[] = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString("ascii", off + 4, off + 8), body = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") { width = body.readUInt32BE(0); height = body.readUInt32BE(4); bitDepth = body[8]; colorType = body[9]; interlace = body[12]; }
    else if (type === "IDAT") idat.push(body);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  const channels = ({ 0: 1, 2: 3, 4: 2, 6: 4 } as Record<number, number>)[colorType];
  if (bitDepth !== 8 || !channels || interlace) throw new Error(`unsupported PNG (depth ${bitDepth}, colour type ${colorType}, interlace ${interlace})`);
  const raw = inflateSync(Buffer.concat(idat)), stride = width * channels, px = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? px[dst + x - channels] : 0, b = y ? px[dst - stride + x] : 0, c = y && x >= channels ? px[dst - stride + x - channels] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[dst + x] = v & 255;
    }
  }
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * channels;
    if (channels === 4) data.set(px.subarray(s, s + 4), i * 4);
    else if (channels === 3) { data[i * 4] = px[s]; data[i * 4 + 1] = px[s + 1]; data[i * 4 + 2] = px[s + 2]; data[i * 4 + 3] = 255; }
    else { const g = px[s]; data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g; data[i * 4 + 3] = channels === 2 ? px[s + 1] : 255; }
  }
  return { width, height, data };
}

/** Share of pixels whose RGBA differs by more than `threshold` in any channel; null when sizes differ. */
export function diffShare(a: Image, b: Image, threshold = 8): number | null {
  if (a.width !== b.width || a.height !== b.height) return null;
  let n = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (Math.abs(a.data[i] - b.data[i]) > threshold || Math.abs(a.data[i + 1] - b.data[i + 1]) > threshold || Math.abs(a.data[i + 2] - b.data[i + 2]) > threshold) n++;
  }
  return n / (a.width * a.height);
}

if (import.meta.main) {
  const [before, after, tol = "0.001"] = process.argv.slice(2);
  if (!before || !after) { console.error("usage: node design/tools/pngdiff.ts <beforeDir> <afterDir> [tolerance]"); process.exit(2); }
  let bad = 0;
  for (const f of readdirSync(before).filter((f) => f.endsWith(".png")).sort()) {
    let share: number | null;
    try { share = diffShare(decodePNG(readFileSync(join(before, f))), decodePNG(readFileSync(join(after, f)))); }
    catch (e) { console.log(`MISSING  ${f}  ${(e as Error).message}`); bad++; continue; }
    const ok = share !== null && share <= Number(tol);
    if (!ok) bad++;
    console.log(`${ok ? "same   " : "CHANGED"}  ${share === null ? "size differs" : (share * 100).toFixed(3) + "%"}  ${f}`);
  }
  console.log(bad ? `${bad} changed` : "no visual change");
  process.exit(bad ? 1 : 0);
}
