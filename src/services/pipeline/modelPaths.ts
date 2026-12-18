import type { CropId } from '../../models/types';

/**
 * Model files a scan loads. The pipeline and the offline download screen both read these,
 * so "Ready offline" always checks the exact files a scan will ask for.
 */
export const LEAF_DETECTOR_MODEL = '/models/yolo11n_leaf_v1_best.onnx';
export const TOMATO_MAIN_MODEL = '/models/tomato_mobilenetv3_v2_gradcam.onnx';
export const TOMATO_HEALTHY_CHECK_MODEL = '/models/tomato_field_healthy_check_gradcam.onnx';
export const POTATO_MODEL = '/models/potato_field_mixed_gradcam.onnx';
export const CHILLI_MODEL = '/models/chilli_disease.onnx';
export const MAIZE_MODEL = '/models/maize_field_gradcam.onnx';
export const BANANA_MODEL = '/models/banana_field_gradcam.onnx';
/** Runs first on every scan: refuses photos that are not a leaf (selfies, rooms, objects). */
export const LEAF_GATE_MODEL = '/models/leaf_gate_v2.onnx';

/** Crops with a trained model, and every file a scan of that crop needs (leaf check + classifier). */
export const SCAN_MODELS = {
  tomato: [TOMATO_MAIN_MODEL, TOMATO_HEALTHY_CHECK_MODEL, LEAF_DETECTOR_MODEL, LEAF_GATE_MODEL],
  potato: [POTATO_MODEL, LEAF_DETECTOR_MODEL, LEAF_GATE_MODEL],
  chilli: [CHILLI_MODEL, LEAF_DETECTOR_MODEL, LEAF_GATE_MODEL],
  maize: [MAIZE_MODEL, LEAF_DETECTOR_MODEL, LEAF_GATE_MODEL],
  banana: [BANANA_MODEL, LEAF_DETECTOR_MODEL, LEAF_GATE_MODEL],
} as const satisfies Partial<Record<CropId, readonly string[]>>;

export type OfflineCropId = keyof typeof SCAN_MODELS;
export const OFFLINE_CROPS = Object.keys(SCAN_MODELS) as OfflineCropId[];
