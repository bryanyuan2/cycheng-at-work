/**
 * Reads the parts of a HEIF/HEIC container that heic-convert does not return: the EXIF block
 * and the ICC colour profile (`colr` box of type `prof` or `rICC`) of the primary image.
 * Never throws; missing or damaged parts come back undefined.
 */

export interface HeifInfo {
  exif?: Uint8Array;
  icc?: Uint8Array;
}

interface Box {
  type: string;
  /** Start of the payload (after the header). */
  start: number;
  end: number;
}

function* boxes(buf: Uint8Array, view: DataView, start: number, end: number): Generator<Box> {
  let at = start;
  while (at + 8 <= end) {
    let size = view.getUint32(at);
    const type = String.fromCharCode(...buf.subarray(at + 4, at + 8));
    let header = 8;
    if (size === 1) {
      if (at + 16 > end) return;
      size = Number(view.getBigUint64(at + 8));
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header || at + size > end) return;
    yield { type, start: at + header, end: at + size };
    at += size;
  }
}

function child(buf: Uint8Array, view: DataView, parent: Box, type: string, skip = 0): Box | undefined {
  for (const box of boxes(buf, view, parent.start + skip, parent.end)) if (box.type === type) return box;
  return undefined;
}

function readSized(view: DataView, at: number, size: number): number {
  if (size === 0) return 0;
  if (size === 4) return view.getUint32(at);
  if (size === 8) return Number(view.getBigUint64(at));
  if (size === 2) return view.getUint16(at);
  throw new Error(`unsupported field size ${size}`);
}

interface Extent {
  offset: number;
  length: number;
}

interface Location {
  method: number;
  extents: Extent[];
}

function parseIloc(view: DataView, box: Box): Map<number, Location> {
  const out = new Map<number, Location>();
  let at = box.start;
  const version = view.getUint8(at);
  at += 4;
  const sizes = view.getUint8(at);
  const offsetSize = sizes >> 4;
  const lengthSize = sizes & 0xf;
  const sizes2 = view.getUint8(at + 1);
  const baseOffsetSize = sizes2 >> 4;
  const indexSize = version === 1 || version === 2 ? sizes2 & 0xf : 0;
  at += 2;
  const itemCount = version < 2 ? view.getUint16(at) : view.getUint32(at);
  at += version < 2 ? 2 : 4;
  for (let i = 0; i < itemCount; i++) {
    const id = version < 2 ? view.getUint16(at) : view.getUint32(at);
    at += version < 2 ? 2 : 4;
    let method = 0;
    if (version === 1 || version === 2) {
      method = view.getUint16(at) & 0xf;
      at += 2;
    }
    at += 2; // data_reference_index
    const base = readSized(view, at, baseOffsetSize);
    at += baseOffsetSize;
    const extentCount = view.getUint16(at);
    at += 2;
    const extents: Extent[] = [];
    for (let e = 0; e < extentCount; e++) {
      at += indexSize;
      const offset = readSized(view, at, offsetSize);
      at += offsetSize;
      const length = readSized(view, at, lengthSize);
      at += lengthSize;
      extents.push({ offset: base + offset, length });
    }
    out.set(id, { method, extents });
  }
  return out;
}

function parseInfe(buf: Uint8Array, view: DataView, iinf: Box): Map<number, string> {
  const types = new Map<number, string>();
  const version = view.getUint8(iinf.start);
  const skip = 4 + (version === 0 ? 2 : 4);
  for (const box of boxes(buf, view, iinf.start + skip, iinf.end)) {
    if (box.type !== "infe") continue;
    const v = view.getUint8(box.start);
    if (v < 2) continue;
    let at = box.start + 4;
    const id = v === 2 ? view.getUint16(at) : view.getUint32(at);
    at += (v === 2 ? 2 : 4) + 2;
    types.set(id, String.fromCharCode(...buf.subarray(at, at + 4)));
  }
  return types;
}

function parsePrimary(view: DataView, pitm: Box | undefined): number | undefined {
  if (!pitm) return undefined;
  const version = view.getUint8(pitm.start);
  return version === 0 ? view.getUint16(pitm.start + 4) : view.getUint32(pitm.start + 4);
}

/** 1-based ipco property indices associated with each item. */
function parseIpma(view: DataView, box: Box): Map<number, number[]> {
  const out = new Map<number, number[]>();
  const version = view.getUint8(box.start);
  const flags = view.getUint32(box.start) & 0xffffff;
  let at = box.start + 4;
  const count = view.getUint32(at);
  at += 4;
  for (let i = 0; i < count; i++) {
    const id = version < 1 ? view.getUint16(at) : view.getUint32(at);
    at += version < 1 ? 2 : 4;
    const n = view.getUint8(at);
    at += 1;
    const props: number[] = [];
    for (let j = 0; j < n; j++) {
      if (flags & 1) {
        props.push(view.getUint16(at) & 0x7fff);
        at += 2;
      } else {
        props.push(view.getUint8(at) & 0x7f);
        at += 1;
      }
    }
    out.set(id, props);
  }
  return out;
}

function iccFromColr(buf: Uint8Array, box: Box): Uint8Array | undefined {
  const kind = String.fromCharCode(...buf.subarray(box.start, box.start + 4));
  if (kind !== "prof" && kind !== "rICC") return undefined;
  const icc = buf.subarray(box.start + 4, box.end);
  // A valid ICC profile has the "acsp" signature at byte 36.
  if (icc.length < 132 || String.fromCharCode(...icc.subarray(36, 40)) !== "acsp") return undefined;
  return icc;
}

function readItem(buf: Uint8Array, loc: Location, idat: Box | undefined): Uint8Array | undefined {
  const base = loc.method === 1 ? idat?.start : loc.method === 0 ? 0 : undefined;
  if (base === undefined) return undefined;
  const limit = loc.method === 1 && idat ? idat.end : buf.length;
  const parts: Uint8Array[] = [];
  for (const { offset, length } of loc.extents) {
    const from = base + offset;
    const to = length === 0 ? limit : from + length;
    if (to > limit) return undefined;
    parts.push(buf.subarray(from, to));
  }
  return Buffer.concat(parts);
}

export function readHeif(data: Uint8Array): HeifInfo {
  const info: HeifInfo = {};
  try {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let found: Box | undefined;
    for (const box of boxes(data, view, 0, data.length)) if (box.type === "meta") found = box;
    if (!found) return info;
    const meta = found;
    // meta is a FullBox: skip version and flags.
    const sub = (type: string): Box | undefined => child(data, view, meta, type, 4);
    const primary = parsePrimary(view, sub("pitm"));
    const iinf = sub("iinf");
    const iloc = sub("iloc");
    const idat = sub("idat");
    const iprp = sub("iprp");

    if (iprp) {
      const ipco = child(data, view, iprp, "ipco");
      const ipma = child(data, view, iprp, "ipma");
      if (ipco) {
        const props = [...boxes(data, view, ipco.start, ipco.end)];
        const assoc = ipma && primary !== undefined ? parseIpma(view, ipma).get(primary) : undefined;
        const candidates = assoc ? assoc.map((i) => props[i - 1]) : props;
        for (const prop of candidates) {
          if (prop?.type !== "colr") continue;
          const icc = iccFromColr(data, prop);
          if (icc) {
            info.icc = icc;
            break;
          }
        }
      }
    }

    if (iinf && iloc) {
      const types = parseInfe(data, view, iinf);
      const locations = parseIloc(view, iloc);
      for (const [id, type] of types) {
        if (type !== "Exif") continue;
        const loc = locations.get(id);
        const payload = loc ? readItem(data, loc, idat) : undefined;
        if (!payload || payload.length < 4) continue;
        const headerOffset = new DataView(payload.buffer, payload.byteOffset, payload.byteLength).getUint32(0);
        const tiff = payload.subarray(4 + headerOffset);
        if (tiff.length > 8) info.exif = tiff;
        break;
      }
    }
  } catch {
    // A damaged container still decodes or fails in heic-convert; metadata is best effort.
  }
  return info;
}
