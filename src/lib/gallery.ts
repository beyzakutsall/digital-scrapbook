// Photos from the tablet's gallery (multi-select, Android photo picker — no storage
// permission needed) and straight from the camera.

import { Camera, MediaTypeSelection } from '@capacitor/camera';
import { isNative } from '../storage/backend';
import { pickFiles } from './assets';

async function toFile(webPath: string, name: string): Promise<File> {
  const blob = await (await fetch(webPath)).blob();
  return new File([blob], name, { type: blob.type || 'image/jpeg' });
}

export async function pickFromGallery(): Promise<File[]> {
  if (!isNative) return pickFiles('image/*');
  const r = await Camera.chooseFromGallery({ mediaType: MediaTypeSelection.Photo, allowMultipleSelection: true, limit: 40, quality: 92 });
  const out: File[] = [];
  let i = 1;
  for (const m of r.results) if (m.webPath) out.push(await toFile(m.webPath, `Photo ${i++}`));
  return out;
}

export async function takePhoto(): Promise<File[]> {
  if (!isNative) return pickFiles('image/*;capture=camera', false);
  const m = await Camera.takePhoto({ quality: 90 });
  return m.webPath ? [await toFile(m.webPath, `Camera ${new Date().toLocaleDateString()}`)] : [];
}
