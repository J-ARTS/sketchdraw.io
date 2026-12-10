import type { ComponentSet, SketchDocument } from '@/domain';
import { AWS_GROUP_SET_ID } from '@/catalog/aws-groups';
import { prepareExport } from '@/interop/export';
import { loadAllOfficialLibraries } from '@/renderer/lib/official-library';
import { loadLucideLibrary } from '@/renderer/lib/lucide-library';

/**
 * What the app hands a local agent beyond the document (#330): the libraries of the library panel that are loaded on
 * demand, and a picture of a page. Nothing here is loaded or drawn until an agent asks for it.
 */

/**
 * The complete icon libraries and the Lucide icons. The AWS group frames are left out: they are containers with a
 * look of their own, not components an agent can add by a type.
 */
export async function loadAgentLibraries(): Promise<ComponentSet[]> {
  const [official, lucide] = await Promise.all([loadAllOfficialLibraries().catch(() => []), loadLucideLibrary().catch(() => [])]);
  return [...official, ...lucide].filter((set) => set.id !== AWS_GROUP_SET_ID);
}

/** One page as SVG, drawn by the export of the app, without the embedded copy of the document. */
export function agentPageSvg(document: SketchDocument, pageId: string): string {
  return prepareExport(document, 'svg', { pageId, embedDocument: false }).contents;
}

/** The size the SVG gives itself: its view box, in document units. */
function viewBoxSize(svg: string): { width: number; height: number } | null {
  const box = /<svg\b[^>]*\bviewBox="\s*[-\d.eE]+[\s,]+[-\d.eE]+[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)\s*"/.exec(svg);
  const width = box ? Number(box[1]) : 0;
  const height = box ? Number(box[2]) : 0;
  return width > 0 && height > 0 ? { width, height } : null;
}

/**
 * Draws the SVG into a PNG whose longer side has at most `maxSize` pixels, on white, and returns it as base64. The
 * SVG is loaded as an image, where scripts and external resources are never run or fetched; only pixels leave here.
 */
export async function rasterizeAgentPage(svg: string, maxSize: number): Promise<{ data: string; width: number; height: number }> {
  const size = viewBoxSize(svg);
  if (!size || typeof document === 'undefined' || typeof Image === 'undefined') throw new Error('The page cannot be drawn here.');
  // A small diagram is enlarged up to twice, so that its text stays readable in the picture.
  const scale = Math.min(2, maxSize / Math.max(size.width, size.height));
  const image = new Image();
  image.decoding = 'async';
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('The page could not be drawn.'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(size.width * scale));
  canvas.height = Math.max(1, Math.round(size.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('The page could not be drawn.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/png');
  return { data: url.slice(url.indexOf(',') + 1), width: canvas.width, height: canvas.height };
}
