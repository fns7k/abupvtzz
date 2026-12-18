// Alternativa para instalações do Blender sem libextern_draco.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions'
import draco from 'draco3dgltf'
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.encoder': await draco.createEncoderModule({}),
  'draco3d.decoder': await draco.createDecoderModule({}),
})
for (const filename of ['galeria.glb', 'sala.glb']) {
  const path = fileURLToPath(new URL('../public/models/' + filename, import.meta.url))
  const doc = await io.read(path)
  if (doc.getRoot().listExtensionsUsed().some(e => e.extensionName === 'KHR_draco_mesh_compression')) continue
  doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({
    method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER,
    quantizationBits: { POSITION: 16, TEXCOORD: 14, COLOR: 8 },
    encodeSpeed: 4, decodeSpeed: 5,
  })
  const output = await io.writeBinary(doc)
  const check = await io.readBinary(output)
  if (check.getRoot().listMeshes().length !== doc.getRoot().listMeshes().length) {
    throw Error('A verificação de malhas falhou em ' + filename)
  }
  await writeFile(path, output)
}
