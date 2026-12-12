export function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => {
    if (blob?.type === type) resolve(blob);
    else reject(new Error("Your browser could not encode " + type));
  }, type, quality));
}
