const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export type CompressedProductImage = {
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  base64: string;
  bytes: number;
  width: number;
  height: number;
};

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error("Could not read the compressed image."));
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const comma = result.indexOf(",");
      if (comma < 0)
        reject(new Error("Could not encode the compressed image."));
      else resolve(result.slice(comma + 1));
    };
    reader.readAsDataURL(blob);
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new Error(
          "This image could not be decoded. Choose a real JPEG, PNG, or WebP file."
        )
      );
    };
    image.src = url;
  });
}

function canvasBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob =>
        blob
          ? resolve(blob)
          : reject(new Error("Your browser could not encode this image.")),
      mimeType,
      quality
    );
  });
}

/**
 * Decode and resize an uploaded product photo in memory. The API limit is on
 * decoded bytes, not base64 length, so the returned `bytes` is checked before
 * the file is sent over the network. JPEG is used for PNG input when needed
 * because PNG's lossless encoder cannot honor a byte target for photographs.
 */
export async function compressProductImage(
  file: File,
  maxBytes = 450 * 1024
): Promise<CompressedProductImage> {
  if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  }

  const image = await loadImage(file);
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error("The selected image has no usable dimensions.");
  }

  let scale = Math.min(
    1,
    2000 / Math.max(image.naturalWidth, image.naturalHeight)
  );
  let lastBlob: Blob | undefined;
  let lastWidth = 0;
  let lastHeight = 0;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare this image.");
    context.drawImage(image, 0, 0, width, height);

    // WebP is compact and accepted by the server. JPEG is the reliable
    // fallback for browsers that cannot encode WebP or for oversized PNGs.
    const preferredMime =
      file.type === "image/webp" ? "image/webp" : "image/jpeg";
    const quality = Math.max(0.42, 0.9 - attempt * 0.055);
    let blob = await canvasBlob(canvas, preferredMime, quality);
    if (blob.type !== preferredMime && preferredMime === "image/webp") {
      blob = await canvasBlob(canvas, "image/jpeg", quality);
    }

    lastBlob = blob;
    lastWidth = width;
    lastHeight = height;
    if (blob.size <= maxBytes) {
      return {
        mimeType: blob.type as CompressedProductImage["mimeType"],
        base64: await readAsDataUrl(blob),
        bytes: blob.size,
        width,
        height,
      };
    }

    // First reduce quality, then reduce dimensions so very large phone photos
    // still have a predictable upper bound without sending a fake upload.
    scale *= attempt >= 5 ? 0.78 : 0.9;
  }

  if (!lastBlob || lastBlob.size > maxBytes) {
    throw new Error(
      "This photo is still larger than 450KB after compression. Choose a smaller image."
    );
  }
  return {
    mimeType: lastBlob.type as CompressedProductImage["mimeType"],
    base64: await readAsDataUrl(lastBlob),
    bytes: lastBlob.size,
    width: lastWidth,
    height: lastHeight,
  };
}
