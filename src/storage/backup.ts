import JSZip from 'jszip';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { AssetMeta, Journal, Palette } from '../model/types';
import { backend, blobToBase64, isNative } from './backend';
import { assetsRepo, journalsRepo, palettesRepo } from './repo';
import { modelsRepo, type ModelMeta } from '../models/store';

const FORMAT = 'digital-scrapbook-backup';
const VERSION = 1;

/** Zips every journal, asset and palette into one file and hands it to the user. */
export async function exportBackup(onProgress?: (msg: string) => void): Promise<string> {
  const zip = new JSZip();
  const summaries = await journalsRepo.list();
  for (const s of summaries) {
    const j = await journalsRepo.load(s.id);
    if (j) zip.file(`journals/${j.id}.json`, JSON.stringify(j));
  }
  const assets = await assetsRepo.list();
  let n = 0;
  for (const a of assets) {
    onProgress?.(`Packing assets ${++n}/${assets.length}`);
    const b = await assetsRepo.blob(a.id, a.mime);
    if (b) zip.file(`blobs/${a.id}`, b);
  }
  zip.file('assets.json', JSON.stringify(assets));
  // the 3D library: models and their pictures (with their credit lines)
  const models = await modelsRepo.list();
  for (const m of models) {
    onProgress?.(`3D modeller ${++n - assets.length}/${models.length}`);
    const glb = await modelsRepo.glb(m.id);
    if (glb) zip.file(`models/${m.id}.glb`, glb);
    const png = await backend.readBlob(`models/${m.id}.png`, 'image/png').catch(() => null);
    if (png) zip.file(`models/${m.id}.png`, png);
  }
  zip.file('models.json', JSON.stringify(models));
  zip.file('palettes.json', JSON.stringify(await palettesRepo.list()));
  zip.file('manifest.json', JSON.stringify({ format: FORMAT, version: VERSION, createdAt: Date.now() }));

  onProgress?.('Compressing…');
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const name = `scrapbook-backup-${stamp}.zip`;

  if (isNative) {
    const data = await blobToBase64(blob);
    // A copy in the shared Documents folder survives uninstalling the app.
    let savedToDocuments = false;
    try {
      await Filesystem.writeFile({ path: `Scrapbook/${name}`, data, directory: Directory.Documents, recursive: true });
      savedToDocuments = true;
    } catch { /* older Android without storage permission: fall back to the share sheet */ }
    const cached = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache, recursive: true });
    try {
      await Share.share({ title: 'Scrapbook backup', url: cached.uri, dialogTitle: 'Save or send your backup' });
    } catch { /* share sheet dismissed */ }
    return savedToDocuments ? `Saved to Documents/Scrapbook/${name}` : 'Backup ready in the share sheet';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return `Downloaded ${name}`;
}

/** Restores a backup. Items already on the device with the same id are replaced;
 *  everything else is kept, so restoring never deletes newer work. */
export async function importBackup(file: Blob, onProgress?: (msg: string) => void): Promise<string> {
  const zip = await JSZip.loadAsync(file);
  const manifest = JSON.parse((await zip.file('manifest.json')?.async('string')) ?? '{}');
  if (manifest.format !== FORMAT) throw new Error('Bu dosya bir scrapbook yedeği değil.');

  const incomingAssets: AssetMeta[] = JSON.parse((await zip.file('assets.json')?.async('string')) ?? '[]');
  let n = 0;
  for (const a of incomingAssets) {
    onProgress?.(`Restoring assets ${++n}/${incomingAssets.length}`);
    const f = zip.file(`blobs/${a.id}`);
    if (f) await backend.writeBlob(`blobs/${a.id}`, new Blob([await f.async('arraybuffer')], { type: a.mime }));
  }
  const existing = await assetsRepo.list();
  const ids = new Set(incomingAssets.map((a) => a.id));
  await assetsRepo.replaceIndex([...incomingAssets, ...existing.filter((a) => !ids.has(a.id))]);

  const incomingModels: ModelMeta[] = JSON.parse((await zip.file('models.json')?.async('string')) ?? '[]');
  for (const m of incomingModels) {
    const glb = zip.file(`models/${m.id}.glb`);
    if (!glb) continue;
    const png = zip.file(`models/${m.id}.png`);
    await modelsRepo.put(m, new Blob([await glb.async('arraybuffer')], { type: 'model/gltf-binary' }),
      png ? new Blob([await png.async('arraybuffer')], { type: 'image/png' }) : null);
  }

  const journalFiles = Object.keys(zip.files).filter((p) => p.startsWith('journals/') && p.endsWith('.json'));
  for (const p of journalFiles) {
    const j = JSON.parse(await zip.file(p)!.async('string')) as Journal;
    await journalsRepo.save(j);
  }

  const incomingPalettes: Palette[] = JSON.parse((await zip.file('palettes.json')?.async('string')) ?? '[]');
  const mine = await palettesRepo.list();
  const pIds = new Set(incomingPalettes.map((p) => p.id));
  await palettesRepo.save([...incomingPalettes, ...mine.filter((p) => !pIds.has(p.id))]);

  return `Restored ${journalFiles.length} journal(s) and ${incomingAssets.length} asset(s).`;
}
