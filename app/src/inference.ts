/** ONNX Runtime Web inference, YOLO decoding, NMS, and battery crop classification. */

import * as ort from "onnxruntime-web";

import { cropDetection, probabilityToBasisPoints } from "./preprocess";
import type { Detection } from "./types";
import type { ImageTensor } from "./preprocess";
import type { AssessRequest } from "./types";
import type { Condition } from "./types";

export const DEVICE_CLASSES = [
  "smartphone", "laptop", "tablet", "router", "charger", "tv_board", "battery_pack", "small_appliance",
] as const;
export const NMS_IOU_THRESHOLD = 0.45;
export const DETECTOR_SCORE_THRESHOLD = 0.20;
export const BATTERY_CLASS_ID = 6;

export interface InferenceResult {
  request: AssessRequest;
  detection: Detection;
  batteryDetected: boolean;
}

let detectorSession: ort.InferenceSession | null = null;
let batterySession: ort.InferenceSession | null = null;

/** Load local ONNX files; no CDN or remote inference path is permitted. */
export async function loadModels(): Promise<void> {
  ort.env.wasm.numThreads = 1;
  const [detector, battery] = await Promise.all([
    ort.InferenceSession.create("/models/detector.onnx", { executionProviders: ["wasm"] }),
    ort.InferenceSession.create("/models/battery.onnx", { executionProviders: ["wasm"] }),
  ]);
  detectorSession = detector;
  batterySession = battery;
}

/** Decode a YOLOv8 output tensor and apply non-maximum suppression. */
export function decodeYolo(output: ort.Tensor, scoreThreshold = DETECTOR_SCORE_THRESHOLD): Detection[] {
  const shape = output.dims;
  if (shape.length !== 3 || shape[0] !== 1) throw new Error("Unexpected YOLO output dimensions");
  const featureCount = Math.min(shape[1], shape[2]);
  const anchorCount = Math.max(shape[1], shape[2]);
  const channelFirst = shape[1] <= shape[2];
  if (featureCount < 4 + DEVICE_CLASSES.length) throw new Error("YOLO output has fewer classes than the configured class map");
  const values = output.data as Float32Array;
  const read = (feature: number, anchor: number): number =>
    channelFirst ? Number(values[feature * anchorCount + anchor]) : Number(values[anchor * featureCount + feature]);
  const candidates: Detection[] = [];
  for (let anchor = 0; anchor < anchorCount; anchor += 1) {
    let classId = 0;
    let confidence = read(4, anchor);
    for (let classIndex = 1; classIndex < DEVICE_CLASSES.length; classIndex += 1) {
      const score = read(4 + classIndex, anchor);
      if (score > confidence) {
        confidence = score;
        classId = classIndex;
      }
    }
    if (confidence < scoreThreshold) continue;
    const scale = Math.max(read(0, anchor), read(1, anchor), read(2, anchor), read(3, anchor)) <= 1.5 ? 640 : 1;
    const centerX = read(0, anchor) * scale;
    const centerY = read(1, anchor) * scale;
    const width = read(2, anchor) * scale;
    const height = read(3, anchor) * scale;
    candidates.push({ classId, confidence, x1: centerX - width / 2, y1: centerY - height / 2,
      x2: centerX + width / 2, y2: centerY + height / 2 });
  }
  return nonMaximumSuppression(candidates, NMS_IOU_THRESHOLD);
}

/** Keep highest-scoring boxes while suppressing excessive overlap of the same class. */
export function nonMaximumSuppression(detections: Detection[], iouThreshold: number): Detection[] {
  const sorted = [...detections].sort((left, right) => right.confidence - left.confidence);
  const selected: Detection[] = [];
  while (sorted.length > 0) {
    const current = sorted.shift();
    if (!current) break;
    selected.push(current);
    for (let index = sorted.length - 1; index >= 0; index -= 1) {
      const candidate = sorted[index];
      if (candidate && candidate.classId === current.classId && intersectionOverUnion(current, candidate) > iouThreshold) {
        sorted.splice(index, 1);
      }
    }
  }
  return selected;
}

/** Run the detector, then classify battery swelling only when a battery is found. */
export async function inferDevice(image: ImageData, condition: Condition, location: AssessRequest["location"]): Promise<InferenceResult> {
  if (!detectorSession || !batterySession) throw new Error("Local ONNX models have not been loaded");
  const detectorInput = imageToTensor(image);
  const detectorOutput = await detectorSession.run({ [detectorSession.inputNames[0] ?? "images"]: detectorInput });
  const output = detectorOutput[detectorSession.outputNames[0] ?? "output0"];
  if (!output) throw new Error("Detector did not return an output tensor");
  const detections = decodeYolo(output);
  const selected = detections[0];
  if (!selected) throw new Error("No electronic device was detected. Take a clearer photo of one device.");
  const battery = detections.find((item) => item.classId === BATTERY_CLASS_ID);
  let swollenBatteryBp: number | null = null;
  if (battery) {
    const crop = cropDetection(image, battery);
    const batteryOutput = await batterySession.run({ [batterySession.inputNames[0] ?? "images"]: tensorFrom(crop) });
    const logits = batteryOutput[batterySession.outputNames[0] ?? "logits"];
    if (!logits) throw new Error("Battery classifier did not return an output tensor");
    const probabilities = softmax(logits.data as Float32Array);
    const swollenProbability = probabilities[1];
    if (swollenProbability === undefined) throw new Error("Battery classifier output is incomplete");
    swollenBatteryBp = probabilityToBasisPoints(swollenProbability);
  }
  return {
    detection: selected,
    batteryDetected: battery !== undefined,
    request: {
      class_id: DEVICE_CLASSES[selected.classId] ?? "unknown_device",
      confidence_bp: probabilityToBasisPoints(selected.confidence),
      swollen_battery_bp: swollenBatteryBp,
      condition,
      location,
    },
  };
}

function imageToTensor(image: ImageData): ort.Tensor {
  const pixels = image.width * image.height;
  const data = new Float32Array(pixels * 3);
  for (let index = 0; index < pixels; index += 1) {
    const offset = index * 4;
    data[index] = image.data[offset] / 255;
    data[pixels + index] = image.data[offset + 1] / 255;
    data[pixels * 2 + index] = image.data[offset + 2] / 255;
  }
  return new ort.Tensor("float32", data, [1, 3, image.height, image.width]);
}

function tensorFrom(input: ImageTensor): ort.Tensor {
  return new ort.Tensor("float32", input.data, input.dims);
}

function softmax(values: Float32Array): number[] {
  const maximum = Math.max(...values);
  const exponentials = Array.from(values, (value) => Math.exp(value - maximum));
  const total = exponentials.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(total) || total <= 0) throw new Error("Battery classifier returned invalid scores");
  return exponentials.map((value) => value / total);
}

function intersectionOverUnion(left: Detection, right: Detection): number {
  const x1 = Math.max(left.x1, right.x1);
  const y1 = Math.max(left.y1, right.y1);
  const x2 = Math.min(left.x2, right.x2);
  const y2 = Math.min(left.y2, right.y2);
  const intersection = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const leftArea = Math.max(0, left.x2 - left.x1) * Math.max(0, left.y2 - left.y1);
  const rightArea = Math.max(0, right.x2 - right.x1) * Math.max(0, right.y2 - right.y1);
  const union = leftArea + rightArea - intersection;
  return union > 0 ? intersection / union : 0;
}
