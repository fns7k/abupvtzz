import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { dedup, prune } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

const MODELS_DIR = path.resolve(process.cwd(), 'public', 'models');
const FILES = ['hero_folhas.glb', 'hero_zafira.glb', 'vitazza-showroom.glb'];

async function main() {
  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression])
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  for (const file of FILES) {
    const fullPath = path.join(MODELS_DIR, file);
    if (!fs.existsSync(fullPath)) {
      console.warn(`[DRACO] Skipping missing file: ${file}`);
      continue;
    }

    const beforeBytes = fs.statSync(fullPath).size;
    const doc = await io.read(fullPath);

    // Clean unused accessors/nodes without collapsing distinct named scene meshes
    await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }));

    // Enable high-precision Draco mesh compression (14-bit position quantization for crisp glass CAD!)
    const isHero = file.startsWith('hero_');
    doc
      .createExtension(KHRDracoMeshCompression)
      .setRequired(true)
      .setEncoderOptions({
        method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,
        encodeSpeed: 5,
        decodeSpeed: 5,
        quantizationBits: {
          POSITION: isHero ? 14 : 13,
          NORMAL: 10,
          TEX_COORD: 12,
          COLOR: 8,
          GENERIC: 12,
        },
      });

    await io.write(fullPath, doc);
    const afterBytes = fs.statSync(fullPath).size;
    const mb = (afterBytes / (1024 * 1024)).toFixed(2);
    const ratio = ((1 - afterBytes / beforeBytes) * 100).toFixed(1);
    console.log(
      `[DRACO] ${file}: ${(beforeBytes / 1024).toFixed(1)} KB -> ${(afterBytes / 1024).toFixed(1)} KB (${mb} MB, -${ratio}%)`,
    );
  }
}

main().catch((err) => {
  console.error('[DRACO] Compression failed:', err);
  process.exit(1);
});
