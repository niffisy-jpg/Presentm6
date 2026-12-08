export function drawStegoBase64ToCanvas(
  canvas: HTMLCanvasElement,
  imageBase64: string,
): Promise<void> {
  return new Promise((resolve) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      resolve();
      return;
    }

    canvas.width = 800;
    canvas.height = 400;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!imageBase64) {
      resolve();
      return;
    }

    const img = new Image();
    img.onload = () => {
      canvas.width = img.width || 800;
      canvas.height = img.height || 400;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = imageBase64;
  });
}

/**
 * Generates a pure #000000 PNG with #030303 hidden text using HTML5 Canvas.
 * Used exclusively inside Creator Setup Mode (?setup=true).
 */
export function generateStegoPngDataUrl(secretText: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Pitch-black #000000 background
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const normalized = secretText.trim().toUpperCase() || 'DARKCODE';

  // Auto-fit font size so any code fits cleanly within 800x400
  let fontSize = 112;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  while (fontSize > 28) {
    ctx.font = `700 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
    if (ctx.measureText(normalized).width <= 700) break;
    fontSize -= 4;
  }

  // Ultra-dark #030303 text — invisible to the naked eye on #000000
  ctx.fillStyle = '#030303';
  ctx.fillText(normalized, canvas.width / 2, canvas.height / 2);

  return canvas.toDataURL('image/png');
}

export function downloadCanvasPng(
  canvas: HTMLCanvasElement,
  filename = 'dark_layer_clue.png',
): void {
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
