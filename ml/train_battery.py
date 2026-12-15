"""Train a deterministic two-class battery swelling classifier."""

from __future__ import annotations

import argparse
import json
import random
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torch import nn
from torch.utils.data import DataLoader, Dataset

try:
    from .models import BatteryClassifier
except ImportError:
    from models import BatteryClassifier


@dataclass(frozen=True, slots=True)
class BatteryConfig:
    """Reproducible image-classifier settings and local dataset paths."""

    dataset: Path
    output: Path
    epochs: int = 10
    image_size: int = 96
    batch_size: int = 8
    seed: int = 42


class BatteryFolder(Dataset[tuple[torch.Tensor, torch.Tensor]]):
    """Load images from class-named directories without torchvision dependency."""

    def __init__(self, root: Path, image_size: int) -> None:
        self.root = root
        self.image_size = image_size
        self.classes = ["not_swollen", "swollen"]
        self.items = [(path, index) for index, name in enumerate(self.classes)
                      for path in sorted((root / name).glob("*")) if path.is_file()]
        if not self.items:
            raise ValueError(f"no battery images found under {root}")
        if {label for _, label in self.items} != {0, 1}:
            raise ValueError(f"both battery classes must contain images under {root}")

    def __len__(self) -> int:
        return len(self.items)

    def __getitem__(self, index: int) -> tuple[torch.Tensor, torch.Tensor]:
        path, label = self.items[index]
        image = Image.open(path).convert("RGB").resize((self.image_size, self.image_size))
        array = np.asarray(image, dtype=np.float32) / 255.0
        tensor = torch.from_numpy(array).permute(2, 0, 1)
        return tensor, torch.tensor(label, dtype=torch.long)


def train(config: BatteryConfig) -> Path:
    """Train and save model weights plus measured validation metrics."""
    if config.epochs < 1 or config.image_size < 1 or config.batch_size < 1:
        raise ValueError("epochs, image size, and batch size must be positive")
    random.seed(config.seed)
    np.random.seed(config.seed)
    torch.manual_seed(config.seed)
    train_data = BatteryFolder(config.dataset / "train", config.image_size)
    val_data = BatteryFolder(config.dataset / "val", config.image_size)
    train_loader = DataLoader(train_data, batch_size=config.batch_size, shuffle=True, num_workers=0)
    val_loader = DataLoader(val_data, batch_size=config.batch_size, shuffle=False, num_workers=0)
    model = BatteryClassifier()
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
    criterion = nn.CrossEntropyLoss()
    for _epoch in range(config.epochs):
        model.train()
        for images, labels in train_loader:
            optimizer.zero_grad(set_to_none=True)
            loss = criterion(model(images), labels)
            loss.backward()
            optimizer.step()
    model.eval()
    correct = 0
    total = 0
    with torch.no_grad():
        for images, labels in val_loader:
            predictions = model(images).argmax(dim=1)
            correct += int((predictions == labels).sum().item())
            total += int(labels.numel())
    config.output.mkdir(parents=True, exist_ok=True)
    weights_path = config.output / "battery.pt"
    torch.save({"state_dict": model.state_dict(), "image_size": config.image_size,
                "classes": ["not_swollen", "swollen"]}, weights_path)
    metrics = {"config": {key: str(value) if isinstance(value, Path) else value for key, value in asdict(config).items()},
               "validation_accuracy": correct / total, "validation_examples": total}
    (config.output / "battery_metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    return weights_path


def main() -> int:
    """Run battery-classifier training from CLI arguments."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--epochs", type=int, default=10)
    parser.add_argument("--image-size", type=int, default=96)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    print(train(BatteryConfig(args.dataset, args.output, args.epochs, args.image_size, args.batch_size, args.seed)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
