// Generated from the hand-picked demo photo folder (labels.csv). Do not edit by hand.
import type { CropId } from '../../models/types';

export interface DemoPhoto {
  url: string;
  crop: CropId;
  /** The correct answer (from the dataset label). */
  answer: string;
  setting: 'indoor' | 'outdoor';
  source: string;
  /** The potato model may have been trained on this photo. */
  maySeenInTraining: boolean;
}

export const DEMO_PHOTOS: DemoPhoto[] = [
  {
    "url": "/demo/chilli/healthy-01-outdoor.webp",
    "crop": "chilli",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/healthy-02-outdoor.webp",
    "crop": "chilli",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/healthy-03-outdoor.webp",
    "crop": "chilli",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/healthy-04-outdoor.webp",
    "crop": "chilli",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/leaf-curl-virus-01-outdoor.webp",
    "crop": "chilli",
    "answer": "Leaf Curl Virus",
    "setting": "outdoor",
    "source": "Chili Leaf Disease Dataset (Ulfa et al.)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/leaf-curl-virus-02-outdoor.webp",
    "crop": "chilli",
    "answer": "Leaf Curl Virus",
    "setting": "outdoor",
    "source": "Chili Leaf Disease Dataset (Ulfa et al.)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/nutrient-deficiency-01-outdoor.webp",
    "crop": "chilli",
    "answer": "Nutrient Deficiency",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/nutrient-deficiency-02-outdoor.webp",
    "crop": "chilli",
    "answer": "Nutrient Deficiency",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/nutrient-deficiency-03-outdoor.webp",
    "crop": "chilli",
    "answer": "Nutrient Deficiency",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/nutrient-deficiency-04-outdoor.webp",
    "crop": "chilli",
    "answer": "Nutrient Deficiency",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/nutrient-deficiency-05-outdoor.webp",
    "crop": "chilli",
    "answer": "Nutrient Deficiency",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/powdery-mildew-01-outdoor.webp",
    "crop": "chilli",
    "answer": "Powdery Mildew",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/powdery-mildew-02-outdoor.webp",
    "crop": "chilli",
    "answer": "Powdery Mildew",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/powdery-mildew-03-outdoor.webp",
    "crop": "chilli",
    "answer": "Powdery Mildew",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/powdery-mildew-04-outdoor.webp",
    "crop": "chilli",
    "answer": "Powdery Mildew",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/chilli/powdery-mildew-05-outdoor.webp",
    "crop": "chilli",
    "answer": "Powdery Mildew",
    "setting": "outdoor",
    "source": "Chilli Leaf Disease Classification Dataset (Mendeley 10.17632/tf9dtfz9m6.1)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/early-blight-01-outdoor.webp",
    "crop": "potato",
    "answer": "Early Blight",
    "setting": "outdoor",
    "source": "Tanzania farm photos (Zenodo 8286529)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/early-blight-02-outdoor.webp",
    "crop": "potato",
    "answer": "Early Blight",
    "setting": "outdoor",
    "source": "Tanzania farm photos (Zenodo 8286529)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/early-blight-03-outdoor.webp",
    "crop": "potato",
    "answer": "Early Blight",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/early-blight-04-indoor.webp",
    "crop": "potato",
    "answer": "Early Blight",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": true
  },
  {
    "url": "/demo/potato/early-blight-05-indoor.webp",
    "crop": "potato",
    "answer": "Early Blight",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": true
  },
  {
    "url": "/demo/potato/healthy-01-outdoor.webp",
    "crop": "potato",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "Tanzania farm photos (Zenodo 8286529)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/healthy-02-outdoor.webp",
    "crop": "potato",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "Tanzania farm photos (Zenodo 8286529)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/healthy-03-outdoor.webp",
    "crop": "potato",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "Tanzania farm photos (Zenodo 8286529)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/healthy-04-outdoor.webp",
    "crop": "potato",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "Tanzania farm photos (Zenodo 8286529)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/healthy-05-outdoor.webp",
    "crop": "potato",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "Tanzania farm photos (Zenodo 8286529)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/late-blight-01-outdoor.webp",
    "crop": "potato",
    "answer": "Late Blight",
    "setting": "outdoor",
    "source": "Tanzania farm photos (Zenodo 8286529)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/late-blight-02-outdoor.webp",
    "crop": "potato",
    "answer": "Late Blight",
    "setting": "outdoor",
    "source": "Tanzania farm photos (Zenodo 8286529)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/late-blight-03-outdoor.webp",
    "crop": "potato",
    "answer": "Late Blight",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/potato/late-blight-04-indoor.webp",
    "crop": "potato",
    "answer": "Late Blight",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": true
  },
  {
    "url": "/demo/potato/late-blight-05-indoor.webp",
    "crop": "potato",
    "answer": "Late Blight",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": true
  },
  {
    "url": "/demo/tomato/bacterial-spot-01-outdoor.webp",
    "crop": "tomato",
    "answer": "Bacterial Spot",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/bacterial-spot-02-outdoor.webp",
    "crop": "tomato",
    "answer": "Bacterial Spot",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/bacterial-spot-03-outdoor.webp",
    "crop": "tomato",
    "answer": "Bacterial Spot",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/bacterial-spot-04-indoor.webp",
    "crop": "tomato",
    "answer": "Bacterial Spot",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/bacterial-spot-05-indoor.webp",
    "crop": "tomato",
    "answer": "Bacterial Spot",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/early-blight-01-outdoor.webp",
    "crop": "tomato",
    "answer": "Early Blight",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/early-blight-02-outdoor.webp",
    "crop": "tomato",
    "answer": "Early Blight",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/early-blight-03-outdoor.webp",
    "crop": "tomato",
    "answer": "Early Blight",
    "setting": "outdoor",
    "source": "Pakistan farm photos (Mendeley 3mbnb82mxd)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/early-blight-04-indoor.webp",
    "crop": "tomato",
    "answer": "Early Blight",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/early-blight-05-indoor.webp",
    "crop": "tomato",
    "answer": "Early Blight",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/healthy-01-outdoor.webp",
    "crop": "tomato",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/healthy-02-outdoor.webp",
    "crop": "tomato",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/healthy-03-outdoor.webp",
    "crop": "tomato",
    "answer": "Healthy",
    "setting": "outdoor",
    "source": "Pakistan farm photos (Mendeley 3mbnb82mxd)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/healthy-04-indoor.webp",
    "crop": "tomato",
    "answer": "Healthy",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/healthy-05-indoor.webp",
    "crop": "tomato",
    "answer": "Healthy",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/late-blight-01-outdoor.webp",
    "crop": "tomato",
    "answer": "Late Blight",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/late-blight-02-outdoor.webp",
    "crop": "tomato",
    "answer": "Late Blight",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/late-blight-03-outdoor.webp",
    "crop": "tomato",
    "answer": "Late Blight",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/late-blight-04-indoor.webp",
    "crop": "tomato",
    "answer": "Late Blight",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/late-blight-05-indoor.webp",
    "crop": "tomato",
    "answer": "Late Blight",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/leaf-mold-01-outdoor.webp",
    "crop": "tomato",
    "answer": "Leaf Mold",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/leaf-mold-02-outdoor.webp",
    "crop": "tomato",
    "answer": "Leaf Mold",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/leaf-mold-03-outdoor.webp",
    "crop": "tomato",
    "answer": "Leaf Mold",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/leaf-mold-04-indoor.webp",
    "crop": "tomato",
    "answer": "Leaf Mold",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/leaf-mold-05-indoor.webp",
    "crop": "tomato",
    "answer": "Leaf Mold",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/mosaic-virus-01-outdoor.webp",
    "crop": "tomato",
    "answer": "Mosaic Virus",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/mosaic-virus-02-outdoor.webp",
    "crop": "tomato",
    "answer": "Mosaic Virus",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/mosaic-virus-03-indoor.webp",
    "crop": "tomato",
    "answer": "Mosaic Virus",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/mosaic-virus-04-indoor.webp",
    "crop": "tomato",
    "answer": "Mosaic Virus",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/septoria-leaf-spot-01-outdoor.webp",
    "crop": "tomato",
    "answer": "Septoria Leaf Spot",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/septoria-leaf-spot-02-outdoor.webp",
    "crop": "tomato",
    "answer": "Septoria Leaf Spot",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/septoria-leaf-spot-03-outdoor.webp",
    "crop": "tomato",
    "answer": "Septoria Leaf Spot",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/septoria-leaf-spot-04-indoor.webp",
    "crop": "tomato",
    "answer": "Septoria Leaf Spot",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/septoria-leaf-spot-05-indoor.webp",
    "crop": "tomato",
    "answer": "Septoria Leaf Spot",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/spider-mites-01-indoor.webp",
    "crop": "tomato",
    "answer": "Spider Mites",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/spider-mites-02-indoor.webp",
    "crop": "tomato",
    "answer": "Spider Mites",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/spider-mites-03-indoor.webp",
    "crop": "tomato",
    "answer": "Spider Mites",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/spider-mites-04-indoor.webp",
    "crop": "tomato",
    "answer": "Spider Mites",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/spider-mites-05-indoor.webp",
    "crop": "tomato",
    "answer": "Spider Mites",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/target-spot-01-indoor.webp",
    "crop": "tomato",
    "answer": "Target Spot",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/target-spot-02-indoor.webp",
    "crop": "tomato",
    "answer": "Target Spot",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/target-spot-03-indoor.webp",
    "crop": "tomato",
    "answer": "Target Spot",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/target-spot-04-indoor.webp",
    "crop": "tomato",
    "answer": "Target Spot",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/target-spot-05-indoor.webp",
    "crop": "tomato",
    "answer": "Target Spot",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/yellow-leaf-curl-virus-01-outdoor.webp",
    "crop": "tomato",
    "answer": "Yellow Leaf Curl Virus",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/yellow-leaf-curl-virus-02-outdoor.webp",
    "crop": "tomato",
    "answer": "Yellow Leaf Curl Virus",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/yellow-leaf-curl-virus-03-outdoor.webp",
    "crop": "tomato",
    "answer": "Yellow Leaf Curl Virus",
    "setting": "outdoor",
    "source": "PlantDoc",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/yellow-leaf-curl-virus-04-indoor.webp",
    "crop": "tomato",
    "answer": "Yellow Leaf Curl Virus",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/tomato/yellow-leaf-curl-virus-05-indoor.webp",
    "crop": "tomato",
    "answer": "Yellow Leaf Curl Virus",
    "setting": "indoor",
    "source": "PlantVillage (lab photo)",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/maize/common-rust-01-outdoor.webp",
    "crop": "maize",
    "answer": "Common Rust",
    "setting": "outdoor",
    "source": "Project-AgML corn leaf disease set (China), held-out test photos",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/maize/common-rust-02-outdoor.webp",
    "crop": "maize",
    "answer": "Common Rust",
    "setting": "outdoor",
    "source": "Project-AgML corn leaf disease set (China), held-out test photos",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/maize/common-rust-03-outdoor.webp",
    "crop": "maize",
    "answer": "Common Rust",
    "setting": "outdoor",
    "source": "Project-AgML corn leaf disease set (China), held-out test photos",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/maize/common-rust-04-outdoor.webp",
    "crop": "maize",
    "answer": "Common Rust",
    "setting": "outdoor",
    "source": "Project-AgML corn leaf disease set (China), held-out test photos",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/maize/common-rust-05-outdoor.webp",
    "crop": "maize",
    "answer": "Common Rust",
    "setting": "outdoor",
    "source": "Project-AgML corn leaf disease set (China), held-out test photos",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/maize/northern-leaf-blight-01-outdoor.webp",
    "crop": "maize",
    "answer": "Northern Leaf Blight",
    "setting": "outdoor",
    "source": "Project-AgML corn leaf disease set (China), held-out test photos",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/maize/northern-leaf-blight-02-outdoor.webp",
    "crop": "maize",
    "answer": "Northern Leaf Blight",
    "setting": "outdoor",
    "source": "Project-AgML corn leaf disease set (China), held-out test photos",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/maize/northern-leaf-blight-03-outdoor.webp",
    "crop": "maize",
    "answer": "Northern Leaf Blight",
    "setting": "outdoor",
    "source": "Project-AgML corn leaf disease set (China), held-out test photos",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/maize/northern-leaf-blight-04-outdoor.webp",
    "crop": "maize",
    "answer": "Northern Leaf Blight",
    "setting": "outdoor",
    "source": "Project-AgML corn leaf disease set (China), held-out test photos",
    "maySeenInTraining": false
  },
  {
    "url": "/demo/maize/northern-leaf-blight-05-outdoor.webp",
    "crop": "maize",
    "answer": "Northern Leaf Blight",
    "setting": "outdoor",
    "source": "Project-AgML corn leaf disease set (China), held-out test photos",
    "maySeenInTraining": false
  }
];
