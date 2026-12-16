// Animations that came inside a model file (a bird flapping, a character waving), played
// with three's AnimationMixer on one model instance.

import * as THREE from 'three';

export class ClipPlayer {
  private mixer: THREE.AnimationMixer;
  private action: THREE.AnimationAction | null = null;
  readonly duration: number;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[], name: string | undefined, speed = 1) {
    this.mixer = new THREE.AnimationMixer(root);
    const clip = name ? clips.find((c) => c.name === name) ?? null : null;
    if (clip) {
      this.action = this.mixer.clipAction(clip);
      this.action.timeScale = speed;
      this.action.play();
      this.action.paused = true;
    }
    this.duration = clip ? clip.duration / Math.max(0.05, speed) : 0;
  }

  get active() {
    return !!this.action;
  }

  /** Shows the clip at `t` seconds from its start (wraps when `loop`). */
  seek(t: number, loop: boolean) {
    if (!this.action) return;
    const d = this.action.getClip().duration;
    const local = Math.max(0, t) * this.action.timeScale;
    this.action.time = loop ? local % d : Math.min(local, d - 1e-3);
    this.mixer.update(0);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
