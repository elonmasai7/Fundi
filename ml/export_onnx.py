"""Export float and static-int8 ONNX models and verify inference deviation."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import numpy as np
import onnxruntime as ort
import torch
from onnxruntime.quantization import (
    CalibrationDataReader,
    CalibrationMethod,
    QuantFormat,
    QuantType,
    quantize_static,
)
from ultralytics import YOLO

try:
    from .models import BatteryClassifier
except ImportError:
    from models import BatteryClassifier


class NpyCalibrationReader(CalibrationDataReader):
    """Provide representative input tensors to ONNX Runtime static quantization."""

    def __init__(self, input_name: str, sample_files: list[Path]) -> None:
        self.input_name = input_name
        self.sample_files = sample_files
        self.index = 0

    def get_next(self) -> dict[str, np.ndarray] | None:
        if self.index >= len(self.sample_files):
            return None
        tensor = np.load(self.sample_files[self.index]).astype(np.float32)
        self.index += 1
        return {self.input_name: tensor}

    def rewind(self) -> None:
        self.index = 0


def export_battery(weights: Path, output: Path) -> Path:
    """Export the saved battery CNN to a float ONNX graph."""
    payload: dict[str, Any] = torch.load(weights, map_location="cpu", weights_only=True)
    image_size = int(payload["image_size"])
    model = BatteryClassifier()
    model.load_state_dict(payload["state_dict"])
    model.eval()
    float_path = output / "battery.float.onnx"
    example = torch.zeros((1, 3, image_size, image_size), dtype=torch.float32)
    torch.onnx.export(
        model,
        example,
        float_path,
        input_names=["images"],
        output_names=["logits"],
        dynamic_axes={"images": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
    )
    return float_path


def _sample_files(samples: Path) -> list[Path]:
    files = sorted(samples.glob("*.npy"))
    if not files:
        raise ValueError(f"sample directory contains no .npy files: {samples}")
    return files


def verify_pair(float_path: Path, quantized_path: Path, samples: Path) -> float:
    """Compare float and int8 inference over caller-supplied NPY sample tensors."""
    sample_files = _sample_files(samples)
    float_session = ort.InferenceSession(str(float_path), providers=["CPUExecutionProvider"])
    quant_session = ort.InferenceSession(str(quantized_path), providers=["CPUExecutionProvider"])
    input_name = float_session.get_inputs()[0].name
    quant_input = quant_session.get_inputs()[0].name
    max_deviation = 0.0
    for sample_file in sample_files:
        tensor = np.load(sample_file).astype(np.float32)
        float_result = float_session.run(None, {input_name: tensor})[0]
        quant_result = quant_session.run(None, {quant_input: tensor})[0]
        deviation = float(np.max(np.abs(float_result - quant_result)))
        max_deviation = max(max_deviation, deviation)
    return max_deviation


def quantize_and_verify(float_path: Path, sample_dir: Path, output_path: Path) -> float:
    """Apply static QDQ int8 quantization and return the measured max deviation."""
    samples = _sample_files(sample_dir)
    session = ort.InferenceSession(str(float_path), providers=["CPUExecutionProvider"])
    reader = NpyCalibrationReader(session.get_inputs()[0].name, samples)
    quantize_static(
        str(float_path),
        str(output_path),
        reader,
        quant_format=QuantFormat.QDQ,
        activation_type=QuantType.QInt8,
        weight_type=QuantType.QInt8,
        calibrate_method=CalibrationMethod.MinMax,
        per_channel=True,
    )
    return verify_pair(float_path, output_path, sample_dir)


def export_detector(weights: Path, output: Path, image_size: int) -> Path:
    """Export YOLO weights as a float ONNX graph and place it in output."""
    output.mkdir(parents=True, exist_ok=True)
    exported = Path(YOLO(str(weights)).export(format="onnx", imgsz=image_size, dynamic=True))
    destination = output / "detector.float.onnx"
    if exported.resolve() != destination.resolve():
        import shutil

        shutil.copy2(exported, destination)
    return destination


def main() -> int:
    """Export both trained models and verify int8 output on sample tensors."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--detector", type=Path, required=True, help="trained YOLO .pt weights")
    parser.add_argument("--battery", type=Path, required=True, help="trained battery .pt weights")
    parser.add_argument(
        "--detector-samples", type=Path, required=True,
        help="directory of detector input .npy samples",
    )
    parser.add_argument(
        "--battery-samples", type=Path, required=True,
        help="directory of battery input .npy samples",
    )
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--detector-size", type=int, default=640)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    detector_float = export_detector(args.detector, args.output, args.detector_size)
    detector_quant = args.output / "detector.onnx"
    battery_float = export_battery(args.battery, args.output)
    battery_quant = args.output / "battery.onnx"
    detector_deviation = quantize_and_verify(
        detector_float, args.detector_samples, detector_quant
    )
    battery_deviation = quantize_and_verify(
        battery_float, args.battery_samples, battery_quant
    )
    report = {
        "detector_max_absolute_deviation": detector_deviation,
        "battery_max_absolute_deviation": battery_deviation,
        "quantization": "static-int8-qdq",
    }
    (args.output / "quantization_report.json").write_text(
        json.dumps(report, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
