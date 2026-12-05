/**
 * Reading a picture the person picked, on the device, before anything is uploaded.
 *
 * Real phones hand over things a desktop browser never does: iPhone photos arrive as HEIC, some
 * Android pickers send a File with an empty `type`, and camera shots are 4-12 MB. So the kind of
 * picture is decided from the file name and from the first bytes when the browser gives no type,
 * large pictures are downscaled on the device instead of being refused, and a file that cannot be
 * decoded at all answers with one clear sentence instead of silence.
 */

export type ImageKind = "png" | "jpeg" | "webp" | "gif" | "heic" | null;

/** Above this the browser itself struggles to decode on a phone; the person gets a clear answer. */
export const MAX_SOURCE_BYTES = 30 * 1024 * 1024;

const MIME_KINDS: Record<string, ImageKind> = {
  "image/png": "png",
  "image/jpeg": "jpeg",
  "image/jpg": "jpeg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heic",
  "image/heic-sequence": "heic",
  "image/heif-sequence": "heic",
};

const NAME_KINDS: Record<string, ImageKind> = {
  png: "png",
  jpg: "jpeg",
  jpeg: "jpeg",
  jpe: "jpeg",
  webp: "webp",
  gif: "gif",
  heic: "heic",
  heif: "heic",
};

/** What the browser claims, if it claims anything. */
export function kindFromMime(type: string | undefined | null): ImageKind {
  if (!type) return null;
  return MIME_KINDS[type.toLowerCase()] ?? (type.toLowerCase().startsWith("image/") ? null : null);
}

/** The extension, which is all some pickers give us. */
export function kindFromName(name: string | undefined | null): ImageKind {
  const extension = String(name ?? "").split(".").pop()?.toLowerCase() ?? "";
  return NAME_KINDS[extension] ?? null;
}

const HEIC_BRANDS = ["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1"];

/** The first bytes never lie: PNG, JPEG, WebP, GIF, and the HEIC family behind an ftyp box. */
export function kindFromBytes(bytes: Uint8Array): ImageKind {
  const ascii = (start: number, length: number) =>
    String.fromCharCode(...Array.from(bytes.slice(start, start + length)));
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 3) === "PNG") return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "webp";
  if (bytes.length >= 4 && ascii(0, 3) === "GIF") return "gif";
  if (bytes.length >= 12 && ascii(4, 4) === "ftyp") {
    const brand = ascii(8, 4).toLowerCase();
    if (HEIC_BRANDS.includes(brand)) return "heic";
  }
  return null;
}

async function readHead(file: Blob, length = 32): Promise<Uint8Array> {
  const buffer = await file.slice(0, length).arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * The kind of picture, in the order that survives real pickers: the browser's type, then the file
 * name, then the bytes themselves. A picker that sends no type and no useful name still works.
 */
export async function detectImageKind(file: File): Promise<ImageKind> {
  const claimed = kindFromMime(file.type);
  if (claimed) return claimed;
  const named = kindFromName(file.name);
  try {
    const sniffed = kindFromBytes(await readHead(file));
    if (sniffed) return sniffed;
  } catch {
    // Reading the head can fail on a file that vanished from the phone; the name still counts.
  }
  return named;
}

/** Decode the picture in the browser. Throws "unreadable" when this browser cannot open it. */
export function loadImageFromFile(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable"));
    };
    image.src = url;
  });
}

/** Shrink a picture to fit inside `maxSide`, keeping its shape. Used before any upload. */
export async function downscale(file: Blob, maxSide: number, quality = 0.9): Promise<Blob> {
  const image = await loadImageFromFile(file);
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("unreadable");
  ctx.drawImage(image, 0, 0, width, height);
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("unreadable"))),
      "image/jpeg",
      quality,
    );
  });
}
