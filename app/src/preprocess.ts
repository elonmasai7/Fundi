/** Pure image scaling and tensor construction for the YOLOv8n browser model. */

export const DETECTOR_SIDE_PX = 640;
export const BATTERY_SIDE_PX = 96;

export interface ImageTensor {
  data: Float32Array;
  dims: [number, number, number, number];
}

/** Draw an image to a fixed square canvas; letterboxing preserves the device aspect ratio. */
export function drawLetterboxed(image: CanvasImageSource, canvas: HTMLCanvasElement, sidePx = DETECTOR_SIDE_PX): CanvasRenderingContext2D {
  canvas.width = sidePx;
  canvas.height = sidePx;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas 2D context is unavailable");
  context.fillStyle = "#808080";
  context.fillRect(0, 0, sidePx, sidePx);
  const dimensions = imageDimensions(image);
  const scale = Math.min(sidePx / dimensions.width, sidePx / dimensions.height);
  const width = Math.round(dimensions.width * scale);
  const height = Math.round(dimensions.height * scale);
  context.drawImage(image, (sidePx - width) / 2, (sidePx - height) / 2, width, height);
  return context;
}

/** Convert RGBA image pixels to the normalized NCHW float tensor expected by ONNX. */
export function imageDataToNchw(image: ImageData): ImageTensor {
  const pixels = image.width * image.height;
  const tensor = new Float32Array(pixels * 3);
  for (let index = 0; index < pixels; index += 1) {
    const offset = index * 4;
    tensor[index] = image.data[offset] / 255;
    tensor[pixels + index] = image.data[offset + 1] / 255;
    tensor[pixels * 2 + index] = image.data[offset + 2] / 255;
  }
  return { data: tensor, dims: [1, 3, image.height, image.width] };
}

/** Validate a model probability and convert it once to integer basis points. */
export function probabilityToBasisPoints(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new RangeError("Model probability must be finite and in [0, 1]");
  }
  return Math.floor(value * 10_000 + 0.5);
}

/** Crop a detection rectangle from an image and resize it for the battery model. */
export function cropDetection(image: ImageData, box: { x1: number; y1: number; x2: number; y2: number }, sidePx = BATTERY_SIDE_PX): ImageTensor {
  const left = Math.max(0, Math.floor(box.x1));
  const top = Math.max(0, Math.floor(box.y1));
  const right = Math.min(image.width, Math.ceil(box.x2));
  const bottom = Math.min(image.height, Math.ceil(box.y2));
  if (right <= left || bottom <= top) throw new RangeError("Detection crop has no area");
  const source = document.createElement("canvas");
  source.width = image.width;
  source.height = image.height;
  const sourceContext = source.getContext("2d");
  if (!sourceContext) throw new Error("Canvas 2D context is unavailable");
  sourceContext.putImageData(image, 0, 0);
  const crop = document.createElement("canvas");
  crop.width = sidePx;
  crop.height = sidePx;
  const context = crop.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas 2D context is unavailable");
  context.drawImage(source, left, top, right - left, bottom - top, 0, 0, sidePx, sidePx);
  return imageDataToNchw(context.getImageData(0, 0, sidePx, sidePx));
}

function imageDimensions(image: CanvasImageSource): { width: number; height: number } {
  if (image instanceof HTMLVideoElement) return { width: image.videoWidth, height: image.videoHeight };
  if (image instanceof HTMLImageElement) return { width: image.naturalWidth, height: image.naturalHeight };
  if (image instanceof HTMLCanvasElement) return { width: image.width, height: image.height };
  if (image instanceof ImageBitmap) return { width: image.width, height: image.height };
  throw new TypeError("Unsupported image source");
}
