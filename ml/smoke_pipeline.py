"""Exercise the complete model pipeline on temporary synthetic images and labels."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from ml.data.prepare import PrepareConfig, prepare_dataset
from ml.evaluate import write_evaluation
from ml.export_onnx import export_battery, export_detector, quantize_and_verify
from ml.train_battery import BatteryConfig, train as train_battery
from ml.train_detector import DetectorConfig, train as train_detector


def create_detection_data(root: Path) -> Path:
    """Generate small labelled RGB images for the one-epoch detector smoke run."""
    image_dir = root / "detection-images"
    image_dir.mkdir(parents=True)
    annotations: list[str] = []
    for index in range(12):
        image = Image.new("RGB", (96, 96), (24, 30, 25))
        draw = ImageDraw.Draw(image)
        offset = index % 5
        draw.rectangle((20 + offset, 18, 72, 78), fill=(120, 145, 130), outline=(230, 230, 220))
        name = f"device_{index:02d}.png"
        image.save(image_dir / name)
        annotations.append(json.dumps({"image": name, "class": "smartphone", "bbox": [0.5, 0.5, 0.55, 0.62]}))
    annotation_file = root / "annotations.jsonl"
    annotation_file.write_text("\n".join(annotations) + "\n", encoding="utf-8")
    return prepare_dataset(PrepareConfig(
        images_dir=image_dir, annotations=annotation_file, output_dir=root / "yolo",
        classes_file=Path(__file__).parent / "data" / "classes.yaml", seed=42,
    ))


def create_battery_data(root: Path, side: int = 32) -> Path:
    """Create balanced synthetic battery image folders for classifier smoke training."""
    dataset = root / "battery-data"
    for split, count in (("train", 4), ("val", 2)):
        for class_index, class_name in enumerate(("not_swollen", "swollen")):
            folder = dataset / split / class_name
            folder.mkdir(parents=True, exist_ok=True)
            for index in range(count):
                image = Image.new("RGB", (side, side), (40, 45, 42))
                draw = ImageDraw.Draw(image)
                if class_index == 0:
                    draw.rectangle((9, 4, 23, 28), fill=(120, 130, 122))
                else:
                    draw.ellipse((5, 4, 27, 29), fill=(150, 125, 112))
                image.save(folder / f"sample_{index}.png")
    return dataset


def write_samples(directory: Path, side: int) -> None:
    """Write a deterministic tensor shaped for the exported ONNX model input."""
    directory.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(42)
    np.save(directory / "sample.npy", rng.random((1, 3, side, side), dtype=np.float32))


def main() -> int:
    """Train, export, quantize, verify, and evaluate both models on synthetic data."""
    with tempfile.TemporaryDirectory(prefix="fundi-ml-smoke-") as temporary:
        root = Path(temporary)
        data_yaml = create_detection_data(root)
        detector_weights = train_detector(DetectorConfig(
            data=data_yaml, output=root / "detector-artifacts", epochs=1,
            image_size=64, batch_size=2, seed=42,
        ))
        battery_dataset = create_battery_data(root)
        battery_weights = train_battery(BatteryConfig(
            dataset=battery_dataset, output=root / "battery-artifacts", epochs=1,
            image_size=32, batch_size=2, seed=42,
        ))
        onnx_dir = root / "onnx"
        detector_float = export_detector(detector_weights, onnx_dir, 64)
        battery_float = export_battery(battery_weights, onnx_dir)
        detector_samples = root / "detector-samples"
        battery_samples = root / "battery-samples"
        write_samples(detector_samples, 64)
        write_samples(battery_samples, 32)
        detector_deviation = quantize_and_verify(
            detector_float, detector_samples, onnx_dir / "detector.onnx",
        )
        battery_deviation = quantize_and_verify(
            battery_float, battery_samples, onnx_dir / "battery.onnx",
        )
        calibration = root / "calibration.json"
        calibration.write_text(json.dumps([
            {"confidence": 0.95, "correct": True}, {"confidence": 0.85, "correct": True},
            {"confidence": 0.75, "correct": False},
        ]), encoding="utf-8")
        write_evaluation(detector_weights, data_yaml, calibration, root / "EVALUATION.md", 64)
        print(json.dumps({
            "status": "synthetic_smoke_complete",
            "detector_quantized_max_deviation": detector_deviation,
            "battery_quantized_max_deviation": battery_deviation,
            "warning": "Synthetic-only smoke results are not real-world model metrics.",
        }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
