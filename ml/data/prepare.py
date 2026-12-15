"""Convert a documented JSONL image-annotation layout into deterministic YOLO data."""

from __future__ import annotations

import argparse
import json
import math
import random
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml


@dataclass(frozen=True, slots=True)
class PrepareConfig:
    """Capture dataset conversion paths and deterministic split settings."""

    images_dir: Path
    annotations: Path
    output_dir: Path
    classes_file: Path
    seed: int


def read_classes(path: Path) -> list[str]:
    """Load detector class order from YAML and reject duplicate class names."""
    document = yaml.safe_load(path.read_text(encoding="utf-8"))
    names = document.get("names") if isinstance(document, dict) else None
    if (
        not isinstance(names, list)
        or not names
        or any(not isinstance(name, str) or not name.strip() for name in names)
    ):
        raise ValueError("classes YAML must contain a non-empty names list")
    if len(set(names)) != len(names):
        raise ValueError("class names must be unique")
    return names


def _parse_record(record: Any, class_ids: dict[str, int], line_number: int) -> dict[str, Any]:
    if not isinstance(record, dict):
        raise ValueError(f"annotation must be an object on line {line_number}")
    image = record.get("image")
    class_name = record.get("class")
    bbox = record.get("bbox")
    relative = Path(image) if isinstance(image, str) else Path(".")
    if not isinstance(image, str) or not image.strip() or relative.is_absolute() or ".." in relative.parts:
        raise ValueError(f"invalid relative image path on line {line_number}")
    if not isinstance(class_name, str) or class_name not in class_ids:
        raise ValueError(f"unknown class on line {line_number}")
    if not isinstance(bbox, list) or len(bbox) != 4:
        raise ValueError(f"bbox must contain four numbers on line {line_number}")
    if any(isinstance(value, bool) or not isinstance(value, (int, float)) for value in bbox):
        raise ValueError(f"bbox contains a non-numeric value on line {line_number}")
    values = [float(value) for value in bbox]
    if any(not math.isfinite(value) or not 0.0 <= value <= 1.0 for value in values):
        raise ValueError(f"bbox values must be finite and normalized on line {line_number}")
    if values[2] <= 0 or values[3] <= 0:
        raise ValueError(f"bbox width and height must be positive on line {line_number}")
    return {"image": relative.as_posix(), "class_id": class_ids[class_name], "bbox": values}


def read_annotations(path: Path, class_ids: dict[str, int]) -> list[dict[str, Any]]:
    """Read image paths and normalized YOLO boxes from newline-delimited JSON."""
    records: list[dict[str, Any]] = []
    for line_number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            raw = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"invalid JSON annotation on line {line_number}") from exc
        records.append(_parse_record(raw, class_ids, line_number))
    if not records:
        raise ValueError("annotations file contains no records")
    return records


def split_records(records: list[dict[str, Any]], seed: int) -> dict[str, list[dict[str, Any]]]:
    """Split unique source images into train, validation, and test partitions."""
    unique = sorted({str(record["image"]) for record in records})
    random.Random(seed).shuffle(unique)
    count = len(unique)
    train_end = max(1, int(count * 0.70))
    val_end = max(train_end, int(count * 0.85))
    splits = {
        "train": set(unique[:train_end]),
        "val": set(unique[train_end:val_end]),
        "test": set(unique[val_end:]),
    }
    if not splits["val"] and count > 1:
        moved = sorted(splits["train"])[-1]
        splits["train"].remove(moved)
        splits["val"].add(moved)
    if not splits["test"] and count > 2:
        moved = sorted(splits["train"])[-1]
        splits["train"].remove(moved)
        splits["test"].add(moved)
    return {
        name: [record for record in records if record["image"] in selected]
        for name, selected in splits.items()
    }


def _copy_image_labels(
    source_root: Path,
    output_root: Path,
    split_name: str,
    items: list[dict[str, Any]],
) -> None:
    grouped: dict[str, list[dict[str, Any]]] = {}
    for item in items:
        grouped.setdefault(str(item["image"]), []).append(item)
    for relative_name, image_records in grouped.items():
        relative = Path(relative_name)
        source = (source_root / relative).resolve()
        if not source.is_relative_to(source_root.resolve()) or not source.is_file():
            raise FileNotFoundError(f"image is missing or escapes the image directory: {relative}")
        destination = output_root / "images" / split_name / relative
        label_path = output_root / "labels" / split_name / relative.with_suffix(".txt")
        destination.parent.mkdir(parents=True, exist_ok=True)
        label_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)
        label_lines = [
            f"{item['class_id']} " + " ".join(f"{value:.8f}" for value in item["bbox"])
            for item in image_records
        ]
        label_path.write_text("\n".join(label_lines) + "\n", encoding="utf-8")


def prepare_dataset(config: PrepareConfig) -> Path:
    """Copy source images and labels into the deterministic YOLO directory tree."""
    names = read_classes(config.classes_file)
    class_ids = {name: index for index, name in enumerate(names)}
    records = read_annotations(config.annotations, class_ids)
    split = split_records(records, config.seed)
    source_root = config.images_dir.resolve()
    config.output_dir.mkdir(parents=True, exist_ok=True)
    for split_name, items in split.items():
        _copy_image_labels(source_root, config.output_dir, split_name, items)
    yaml_data = {
        "path": str(config.output_dir.resolve()),
        "train": "images/train",
        "val": "images/val",
        "test": "images/test",
        "names": names,
    }
    data_yaml = config.output_dir / "data.yaml"
    data_yaml.write_text(yaml.safe_dump(yaml_data, sort_keys=False), encoding="utf-8")
    return data_yaml


def main() -> int:
    """Parse CLI arguments and execute a deterministic dataset conversion."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--images-dir", type=Path, required=True)
    parser.add_argument("--annotations", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--classes", type=Path, default=Path(__file__).with_name("classes.yaml"))
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    result = prepare_dataset(
        PrepareConfig(args.images_dir, args.annotations, args.output, args.classes, args.seed)
    )
    print(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
