// Compare neighbouring luminance samples at a fixed working size.
// Low texture can also indicate a smooth part, so this is advisory only.
export function photoWarning(
  width: number,
  height: number,
  pixels: ArrayLike<number>,
  stride: number,
) {
  const warnings: string[] = [];
  if (Math.min(width, height) < 600)
    warnings.push(
      "Low resolution. Aim for at least 600 pixels on the shorter side.",
    );
  let edges = 0,
    count = 0;
  for (let i = stride + 1; i < pixels.length - stride - 1; i++) {
    if (i % stride === 0 || i % stride === stride - 1) continue;
    const diff =
      4 * pixels[i] -
      pixels[i - stride] -
      pixels[i + stride] -
      pixels[i - 1] -
      pixels[i + 1];
    edges += diff * diff;
    count++;
  }
  if (!count || edges / count < 55)
    warnings.push(
      "Possible blur or low detail. Check edges and markings at full size.",
    );
  return warnings.join(" ");
}
