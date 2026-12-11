/* Parses and decodes SRNX texture frames off the visualizer main thread. */
'use strict';

function parseSrnx(bytes) {
  if (bytes.length < 16) throw new Error('short SRNX frame');
  if (bytes[0] !== 83 || bytes[1] !== 82 || bytes[2] !== 78 || bytes[3] !== 88) throw new Error('bad SRNX magic');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint16(4, true), height = view.getUint16(6, true);
  const format = view.getUint8(8), flags = view.getUint8(9), seed = view.getUint32(12, true);
  if (!width || !height || width > 2048 || height > 2048 || ![0, 1, 2].includes(format)) throw new Error('bad SRNX dimensions or format');
  const bytesPerPixel = format === 0 ? 4 : format === 1 ? 3 : 0;
  let headerBytes = 16, sequence = 0;
  if (bytesPerPixel) {
    const expected = width * height * bytesPerPixel;
    if (bytes.length === 20 + expected) { headerBytes = 20; sequence = view.getUint32(16, true); }
    else if (bytes.length !== 16 + expected) throw new Error('bad SRNX payload length');
  }
  return { width, height, format, flags, seed, sequence, payload: bytes.subarray(headerBytes) };
}

self.onmessage = async event => {
  const frame = event.data || {};
  try {
    const input = new Uint8Array(frame.payload || 0);
    const parsed = frame.rawFrame ? parseSrnx(input) : { ...frame, payload: input };
    const width = parsed.width | 0, height = parsed.height | 0, format = parsed.format | 0;
    const source = parsed.payload;
    let pixels;
    if (format === 0) {
      pixels = source.length === width * height * 4 ? source : source.slice(0, width * height * 4);
    } else if (format === 1) {
      pixels = new Uint8Array(width * height * 4);
      for (let src = 0, dst = 0; dst < pixels.length; src += 3, dst += 4) {
        pixels[dst] = source[src]; pixels[dst + 1] = source[src + 1]; pixels[dst + 2] = source[src + 2]; pixels[dst + 3] = 255;
      }
    } else if (format === 2) {
      const bitmap = await createImageBitmap(new Blob([source], { type: 'image/webp' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const decoded = ctx.getImageData(0, 0, canvas.width, canvas.height);
      parsed.width = canvas.width; parsed.height = canvas.height;
      pixels = decoded.data;
    } else {
      throw new Error('unsupported SRNX pixel format ' + format);
    }
    self.postMessage({ width: parsed.width, height: parsed.height, format, flags: parsed.flags || 0, seed: parsed.seed || 0, sequence: parsed.sequence || 0, pixels }, [pixels.buffer]);
  } catch (error) {
    self.postMessage({ sequence: frame.sequence || 0, error: error?.message || String(error) });
  }
};
