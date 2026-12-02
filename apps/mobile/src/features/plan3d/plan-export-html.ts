export function planExportHtml(input: {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  floorM2: number;
  wallM2: number;
  ceilingM2: number;
  title: string;
  disclaimer: string;
}): string {
  return `<!doctype html><html><body style="font-family:sans-serif;padding:24px">
<h1>${escapeHtml(input.title)}</h1>
<p>${input.lengthCm} × ${input.widthCm} × ${input.heightCm} cm</p>
<p>Floor ${input.floorM2.toFixed(1)} m² · Walls ${input.wallM2.toFixed(1)} m² · Ceiling ${input.ceilingM2.toFixed(1)} m²</p>
<p>${escapeHtml(input.disclaimer)}</p>
</body></html>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
