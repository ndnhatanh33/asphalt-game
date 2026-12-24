// Nén glb: gộp đỉnh trùng, lượng tử hóa, bỏ texture. Cần: npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { weld, quantize, dedup, prune } from '@gltf-transform/functions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), d = await io.read(process.argv[2]);
d.getRoot().listExtensionsUsed().forEach(e => e.extensionName !== 'KHR_mesh_quantization' && e.dispose()); d.getRoot().listTextures().forEach(t => t.dispose());
await d.transform(dedup(), weld(), prune(), quantize({ quantizePosition: 14, quantizeNormal: 10 })); await io.write(process.argv[3], d);
