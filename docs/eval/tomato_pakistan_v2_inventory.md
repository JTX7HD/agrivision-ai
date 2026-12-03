# Pakistan tomato dataset (Mendeley 3mbnb82mxd v2): what is really inside

Downloaded 2026-12-03 with the user's approval. CC BY 4.0, authors M. N. Malik, S. H. Ali, H. Ali (Sukkur IBA).
Zip SHA-256 `2a2b36a8…41f42f50` matches the publisher. Stored in `data/external_field/tomato_pakistan_v2/` (git-ignored).
Inventory script: `scripts/inventory_external_dataset.py` → `data/external_field/tomato_pakistan_v2/inventory.json`.

## Contents

| Part | Photos | Notes |
|---|---|---|
| `Dataset (raw)` | 830 | the real originals; mixed sizes (phone 3072×4080, web 227×227, 416×416 …) |
| `Augmented Dataset` train/val/test | 7,200 | all 224×224; flipped / rotated / resized copies of the 830 originals |

The page's "7,200 images" are the augmented copies, not 7,200 different photos. The augmented train/val/test folders are not
safe to use as given: 5,705 flipped/rotated copy pairs were found, so copies of one photo sit in several splits.

## Overlap with photos we already had

- 282 of the 830 originals are byte-identical to PlantDoc photos already in our tomato experiment, plus 18 near-identical
  (55 of them are in our sealed test split). For 30 of the 282 the class label disagrees with PlantDoc.
- 42 originals are exact duplicates of other originals.
- Overlap with the protected benchmark cannot be checked without reading `data/benchmark/`, which is not allowed.
  Because a third of the originals were copied from PlantDoc, photos from PlantDoc's official test split (the benchmark source)
  may also be inside. Only photos that are clearly the authors' own phone photos should be used.

## The usable part

Photos with phone-camera file names (`IMG-…-WA….jpg`, `IMG_…_….jpg`), with no exact or near match (dHash ≤ 5) to any photo
already used, and with near-duplicates collapsed: **323 photos**.

| Class | Photos |
|---|---|
| Leaf Mold | 146 |
| Healthy | 66 |
| Early Blight | 50 |
| Yellow Leaf Curl Virus | 30 |
| Septoria Leaf Spot | 23 |
| Late Blight | 8 |

A visual sample of 20 shows real field photos (soil, mulch, whole plants, hands). Concerns:

- Several "mold_leaf" photos look like general yellowing (interveinal chlorosis or nutrient problems) rather than typical leaf mold.
- One sampled "healthy" leaf has a brown lesion.
- Many "mold_leaf" photos carry a camera date stamp in the corner. A model could learn "date stamp = leaf mold" (a shortcut);
  the stamp should be cropped off or the photos used for testing only.

Labels need a check by someone who knows tomato diseases before these photos are trusted for training or testing.
