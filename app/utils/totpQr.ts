import { renderSVG } from "uqr";

export function totpQrDataUri(uri: string): string | null {
  if (!uri) return null;
  try {
    const svg = renderSVG(uri, { border: 2 });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  } catch {
    return null;
  }
}
