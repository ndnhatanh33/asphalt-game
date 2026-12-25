// Ảnh vẽ bằng code, giữ ở dạng dữ liệu thô trong RAM. Canvas thì không đủ: khi tiến trình đồ họa của trình duyệt chết, nội dung canvas cũng mất theo.
import * as T from 'three';

export function drawn(w: number, h: number, f: (c: CanvasRenderingContext2D) => void, srgb = false) {
  const e = document.createElement('canvas'); e.width = w; e.height = h; const c = e.getContext('2d', { willReadFrequently: true })!; f(c);
  const t = new T.DataTexture(c.getImageData(0, 0, w, h).data, w, h); e.width = e.height = 0;
  t.flipY = true; t.generateMipmaps = true; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.unpackAlignment = 4; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
}
/** Đưa ảnh của một texture ra dạng vẽ được lên canvas. */
export function picture(t: T.Texture): CanvasImageSource {
  const i = t.image as any; if (!i.data) return i; const e = document.createElement('canvas'); e.width = i.width; e.height = i.height; e.getContext('2d', { willReadFrequently: true })!.putImageData(new ImageData(i.data, i.width, i.height), 0, 0); return e;
}
