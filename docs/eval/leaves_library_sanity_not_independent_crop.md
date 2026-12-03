# Per-class evaluation: Leaves library (sanity, not independent)

- Run: 2026-12-03T12:48:33+00:00  |  folder: `Leaves`  |  preprocessing: `crop`
- Uncertain rule: confidence < 60% or top-two margin < 10 points (same as the app)
- Small classes (< 30 photos) give unreliable percentages: one photo can move a class by 10 points or more.

## Tomato: 90 / 106 correct (84.9%)

- Macro F1 (classes with photos): 84.7%  |  calibration error (ECE): 7.0 points
- Wrong answers given with > 90% confidence: 3 of 16
- Uncertain rule caught 10 of 16 wrong answers, and also flagged 4 of 90 correct ones

| Class | Photos | Correct | Recall | Precision | F1 |
|---|---:|---:|---:|---:|---:|
| Bacterial Spot | 10 | 10 | 100.0% | 71.4% | 83.3% |
| Early Blight | 10 | 8 | 80.0% | 80.0% | 80.0% |
| Late Blight | 12 | 11 | 91.7% | 91.7% | 91.7% |
| Leaf Mold | 10 | 8 | 80.0% | 88.9% | 84.2% |
| Septoria Leaf Spot | 11 | 10 | 90.9% | 90.9% | 90.9% |
| Spider Mites | 10 | 8 | 80.0% | 100.0% | 88.9% |
| Target Spot | 10 | 10 | 100.0% | 100.0% | 100.0% |
| Yellow Leaf Curl Virus | 11 | 11 | 100.0% | 73.3% | 84.6% |
| Mosaic Virus | 11 | 8 | 72.7% | 72.7% | 72.7% |
| Healthy | 11 | 6 | 54.5% | 100.0% | 70.6% |

<details><summary>Confusion table (rows = true class, columns = AI answer)</summary>

| true \ AI | Bacterial Spot | Early Blight | Late Blight | Leaf Mold | Septoria Leaf Spot | Spider Mites | Target Spot | Yellow Leaf Curl Virus | Mosaic Virus | Healthy |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Bacterial Spot | 10 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Early Blight | 1 | 8 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| Late Blight | 0 | 1 | 11 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Leaf Mold | 0 | 1 | 0 | 8 | 0 | 0 | 0 | 1 | 0 | 0 |
| Septoria Leaf Spot | 1 | 0 | 0 | 0 | 10 | 0 | 0 | 0 | 0 | 0 |
| Spider Mites | 2 | 0 | 0 | 0 | 0 | 8 | 0 | 0 | 0 | 0 |
| Target Spot | 0 | 0 | 0 | 0 | 0 | 0 | 10 | 0 | 0 | 0 |
| Yellow Leaf Curl Virus | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 11 | 0 | 0 |
| Mosaic Virus | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 8 | 0 |
| Healthy | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 3 | 6 |

</details>

| Source | Photos | Correct |
|---|---:|---:|
| PlantVillage Anchor Split | 66 | 66 (100%) |
| PlantDoc In-Field Split | 34 | 21 (62%) |
| AgriVision Verified Field Feedback Archive | 5 | 2 (40%) |
| AgriVision Demo Sample | 1 | 1 (100%) |

## Potato: 20 / 30 correct (66.7%)

- Macro F1 (classes with photos): 83.3%  |  calibration error (ECE): 33.2 points
- Wrong answers given with > 90% confidence: 10 of 10
- Uncertain rule caught 0 of 10 wrong answers, and also flagged 0 of 20 correct ones

| Class | Photos | Correct | Recall | Precision | F1 |
|---|---:|---:|---:|---:|---:|
| Early Blight | 10 | 10 | 100.0% | 100.0% | 100.0% |
| Healthy | 10 | 0 | 0.0% | - | - |
| Late Blight | 10 | 10 | 100.0% | 50.0% | 66.7% |

<details><summary>Confusion table (rows = true class, columns = AI answer)</summary>

| true \ AI | Early Blight | Healthy | Late Blight |
|---|---:|---:|---:|
| Early Blight | 10 | 0 | 0 |
| Healthy | 0 | 0 | 10 |
| Late Blight | 0 | 0 | 10 |

</details>

| Source | Photos | Correct |
|---|---:|---:|
| PlantVillage Anchor Split | 25 | 16 (64%) |
| KrishokTech Benchmark Anchor Split | 3 | 2 (67%) |
| PlantDoc In-Field Split | 1 | 1 (100%) |
| KrishokTech Verified Pathology Suite | 1 | 1 (100%) |

## Chilli: 30 / 81 correct (37.0%)

- Macro F1 (classes with photos): 35.3%  |  calibration error (ECE): 47.0 points
- Wrong answers given with > 90% confidence: 25 of 51
- Uncertain rule caught 13 of 51 wrong answers, and also flagged 3 of 30 correct ones

| Class | Photos | Correct | Recall | Precision | F1 |
|---|---:|---:|---:|---:|---:|
| Bacterial Spot | 10 | 1 | 10.0% | 25.0% | 14.3% |
| Cercospora Leaf Spot | 10 | 0 | 0.0% | 0.0% | 0.0% |
| Curl Virus | 10 | 4 | 40.0% | 33.3% | 36.4% |
| Healthy | 10 | 4 | 40.0% | 36.4% | 38.1% |
| Nutrition Deficiency | 10 | 6 | 60.0% | 50.0% | 54.5% |
| Others | 11 | 7 | 63.6% | 41.2% | 50.0% |
| Powdery Mildew | 10 | 8 | 80.0% | 100.0% | 88.9% |
| White Spot | 10 | 0 | 0.0% | 0.0% | 0.0% |

<details><summary>Confusion table (rows = true class, columns = AI answer)</summary>

| true \ AI | Bacterial Spot | Cercospora Leaf Spot | Curl Virus | Healthy | Nutrition Deficiency | Others | Powdery Mildew | White Spot |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Bacterial Spot | 1 | 6 | 1 | 1 | 0 | 1 | 0 | 0 |
| Cercospora Leaf Spot | 2 | 0 | 0 | 3 | 2 | 0 | 0 | 3 |
| Curl Virus | 0 | 0 | 4 | 1 | 3 | 2 | 0 | 0 |
| Healthy | 0 | 0 | 0 | 4 | 0 | 6 | 0 | 0 |
| Nutrition Deficiency | 1 | 0 | 0 | 2 | 6 | 1 | 0 | 0 |
| Others | 0 | 1 | 0 | 0 | 1 | 7 | 0 | 2 |
| Powdery Mildew | 0 | 0 | 0 | 0 | 0 | 0 | 8 | 2 |
| White Spot | 0 | 3 | 7 | 0 | 0 | 0 | 0 | 0 |

</details>

| Source | Photos | Correct |
|---|---:|---:|
| Chilli Leaf Disease Classification Dataset | 43 | 18 (42%) |
| Chili Leaf Disease Dataset | 13 | 4 (31%) |
| Anthracnose Disease in Chilli Plant Mobile Dataset | 10 | 0 (0%) |
| PlantVillage Anchor Split | 8 | 6 (75%) |
| AgriVision Field Feedback Archive | 3 | 0 (0%) |
| KrishokTech Benchmark Anchor Split | 2 | 1 (50%) |
| KrishokTech Verified Pathology Suite | 1 | 1 (100%) |
| PlantDoc In-Field Split | 1 | 0 (0%) |

