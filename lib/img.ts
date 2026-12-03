// Shrink a photo on the phone before sending it over realtime (keeps messages small).
export async function shrinkImage(file: File, max = 480, quality = 0.7): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  let url = c.toDataURL("image/jpeg", quality);
  if (url.length > 150000) url = c.toDataURL("image/jpeg", 0.45);
  return url;
}
