/** Small shared state between the page (React) and the 3D scene, which runs outside React. */
type Listener = () => void;

export const homeStore = {
  /** Index of the crop the visitor tapped (-1 = none). Read every frame by the scene. */
  cropPick: -1,
  /** Set by the scene when the intro animation starts (performance.now() value). */
  introT0: 0,
  /** Current sky colours (3 x rgb), written by the scroll controller, read by the scene. */
  skyNow: null as number[][] | null,
  /** Called by the scene when a different crop leaf faces the camera. */
  front: -1,
  listeners: new Set<Listener>(),
  emit() {
    homeStore.listeners.forEach((l) => l());
  },
  reset() {
    homeStore.cropPick = -1;
    homeStore.introT0 = 0;
    homeStore.skyNow = null;
    homeStore.front = -1;
  },
};
