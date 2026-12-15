"""Train an Ultralytics YOLOv8n detector from a prepared local dataset."""

from __future__ import annotations

import argparse
import csv
import json
import random
from dataclasses import asdict, dataclass
from pathlib import Path
import numpy as np
import torch
from ultralytics import YOLO


@dataclass(frozen=True, slots=True)
class DetectorConfig:
    """Reproducible detector-training parameters and output locations."""

    data: Path
    output: Path
    epochs: int = 30
    image_size: int = 640
    batch_size: int = 8
    seed: int = 42


def _read_last_metrics(path: Path) -> dict[str, float]:
    if not path.is_file():
        raise FileNotFoundError(f"Ultralytics did not produce training metrics: {path}")
    with path.open(encoding="utf-8", newline="") as stream:
        rows = list(csv.DictReader(stream))
    if not rows:
        raise ValueError(f"Ultralytics metrics file is empty: {path}")
    result: dict[str, float] = {}
    for key, value in rows[-1].items():
        if key is not None and value is not None:
            try:
                result[key.strip()] = float(value.strip())
            except ValueError:
                continue
    return result


def train(config: DetectorConfig) -> Path:
    """Train from the local YOLOv8n architecture and save measured training metrics."""
    random.seed(config.seed)
    np.random.seed(config.seed)
    torch.manual_seed(config.seed)
    config.output.mkdir(parents=True, exist_ok=True)
    model = YOLO("yolov8n.yaml")
    model.train(
        data=str(config.data),
        epochs=config.epochs,
        imgsz=config.image_size,
        batch=config.batch_size,
        seed=config.seed,
        deterministic=True,
        project=str(config.output),
        name="detector",
        exist_ok=True,
        pretrained=False,
        device="cpu",
        workers=0,
    )
    run_dir = Path(model.trainer.save_dir)
    best = run_dir / "weights" / "best.pt"
    metrics = {
        "config": {
            key: str(value) if isinstance(value, Path) else value
            for key, value in asdict(config).items()
        },
        "best_weights": str(best),
        "training_metrics": _read_last_metrics(run_dir / "results.csv"),
    }
    (config.output / "detector_metrics.json").write_text(
        json.dumps(metrics, indent=2) + "\n", encoding="utf-8"
    )
    return best


def main() -> int:
    """Run detector training from CLI arguments."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--image-size", type=int, default=640)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    result = train(
        DetectorConfig(args.data, args.output, args.epochs, args.image_size, args.batch_size, args.seed)
    )
    print(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
