# Dataset provenance and preparation

No raw images, labels, or trained weights are distributed with Fundi. Before
training, select a public dataset that explicitly permits the intended
research and commercial use, inspect image and annotation licenses
individually, and record source URL, version, access date, attribution, and
restrictions here.

## Supported input layout

`ml/data/prepare.py` accepts an image directory and JSONL annotation file. Each
non-empty line contains one object:

```json
{"image":"device_0001.jpg","class":"smartphone","bbox":[0.5,0.5,0.4,0.6]}
```

The image path is relative to `--images-dir`. The class must appear in
`ml/data/classes.yaml`. `bbox` is normalized YOLO `x_center,y_center,width,height`
with all values in 0..1 and positive width and height. Each image can have
multiple annotation lines. Images are split by unique source path using a
seeded deterministic shuffle and copied to `images/{train,val,test}` with
matching labels in `labels/{train,val,test}`. Raw data is not copied into this
repository.

The battery classifier expects `train/{not_swollen,swollen}` and
`val/{not_swollen,swollen}` image folders. Battery labels require a validated
annotation process and must not be inferred from synthetic examples.

## Source register

| Dataset | URL / version | License | Accessed | Approved use |
|---|---|---|---|---|
| Not selected | Not selected | Not reviewed | Not accessed | Pending review |

Do not train or publish models until each source entry is completed and its
license permits the intended use. Synthetic fixtures are only for validating
pipeline wiring, not for measuring model quality or safety performance.
