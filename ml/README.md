# ML workflow

Raw datasets and trained weights are not bundled. The conversion input is a
JSONL file with one object annotation per line:

```json
{"image":"device_0001.jpg","class":"smartphone","bbox":[0.5,0.5,0.4,0.6]}
```

`bbox` is normalized YOLO `x_center,y_center,width,height`. Images must be
inside the supplied `--images-dir`; path traversal and unknown classes are
rejected. The split is deterministic by unique image, using the requested seed.

Example sequence:

```bash
python -m pip install -r ml/requirements.txt
python ml/data/prepare.py --images-dir data/images --annotations data/labels.jsonl --output data/yolo
python ml/train_detector.py --data data/yolo/data.yaml --output artifacts/detector --epochs 30
python ml/train_battery.py --dataset data/battery --output artifacts/battery --epochs 10
python ml/export_onnx.py --detector artifacts/detector/detector/weights/best.pt \
  --battery artifacts/battery/battery.pt --detector-samples data/samples/detector \
  --battery-samples data/samples/battery --output artifacts/onnx
python ml/evaluate.py --model artifacts/detector/detector/weights/best.pt \
  --data data/yolo/data.yaml --calibration-json data/calibration_predictions.json
```

Battery data is arranged as `train/{not_swollen,swollen}` and
`val/{not_swollen,swollen}`. Export verification requires caller-supplied `.npy`
input tensors from representative validation images. A calibration record is
`{"confidence": 0.92, "correct": true}`; the evaluation script reports bins
and only suggests a minimum confidence when a measured bin satisfies its
configured 0.90 precision criterion. The dataset owner must review class
balance, licensing, calibration methodology, and safety performance before
using model output operationally.

The optional `ml/smoke_pipeline.py` creates a tiny synthetic dataset and runs
one-epoch CPU training and export checks. Synthetic data verifies the tooling
wiring only; it is not evidence of real-world detector performance.
