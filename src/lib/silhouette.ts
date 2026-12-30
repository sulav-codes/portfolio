import * as THREE from "three";

const GRID = 320; // cells along each side of the distance map

/** Squared distance to the nearest zero along one row or column (Felzenszwalb). */
function spread(values: Float32Array, start: number, stride: number) {
  const source = new Float32Array(GRID);
  for (let i = 0; i < GRID; i++) source[i] = values[start + i * stride];

  const centers = new Int32Array(GRID);
  const bounds = new Float32Array(GRID + 1);
  let last = 0;
  bounds[0] = -Infinity;
  bounds[1] = Infinity;
  for (let i = 1; i < GRID; i++) {
    let cross: number;
    do {
      const c = centers[last];
      cross = (source[i] + i * i - (source[c] + c * c)) / (2 * (i - c));
    } while (cross <= bounds[last] && --last >= 0);
    last += 1;
    centers[last] = i;
    bounds[last] = cross;
    bounds[last + 1] = Infinity;
  }

  for (let i = 0, k = 0; i < GRID; i++) {
    while (bounds[k + 1] < i) k++;
    values[start + i * stride] = (i - centers[k]) ** 2 + source[centers[k]];
  }
}

/**
 * Measures how far each point of a cut-out picture is from the person in it, as
 * a fraction of the picture's width. The neon outline is drawn from this, so it
 * fits whichever transparent picture is used.
 */
export function createDistanceMap(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = GRID;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  // Texture rows run from the bottom up.
  context.translate(0, GRID);
  context.scale(1, -1);
  context.drawImage(image, 0, 0, GRID, GRID);
  const { data } = context.getImageData(0, 0, GRID, GRID);

  const distances = new Float32Array(GRID * GRID);
  for (let i = 0; i < distances.length; i++) {
    const alpha = data[i * 4 + 3] / 255;
    // Half-covered cells start part of the way, which keeps the outline smooth.
    distances[i] = alpha > 0.5 ? 0 : alpha > 0.02 ? (1 - alpha) ** 2 : 1e6;
  }
  for (let x = 0; x < GRID; x++) spread(distances, x, GRID);
  for (let y = 0; y < GRID; y++) spread(distances, y * GRID, 1);

  const pixels = new Uint16Array(distances.length);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = THREE.DataUtils.toHalfFloat(Math.sqrt(distances[i]) / GRID);
  }
  const map = new THREE.DataTexture(
    pixels,
    GRID,
    GRID,
    THREE.RedFormat,
    THREE.HalfFloatType,
  );
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
