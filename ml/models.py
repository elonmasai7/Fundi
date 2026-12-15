"""Small CPU-friendly battery image classifier used by the training/export scripts."""

from __future__ import annotations

import torch
from torch import nn


class BatteryClassifier(nn.Module):
    """Classify a cropped battery image into not-swollen and swollen classes."""

    def __init__(self) -> None:
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(3, 16, kernel_size=3, stride=2, padding=1), nn.ReLU(),
            nn.Conv2d(16, 32, kernel_size=3, stride=2, padding=1), nn.ReLU(),
            nn.Conv2d(32, 64, kernel_size=3, stride=2, padding=1), nn.ReLU(),
            nn.AdaptiveAvgPool2d((1, 1)),
        )
        self.classifier = nn.Linear(64, 2)

    def forward(self, images: torch.Tensor) -> torch.Tensor:
        """Return two raw logits per image, without applying softmax."""
        return self.classifier(self.features(images).flatten(1))
