import { connectorLabelCentre, connectorLabelPlacement, connectorLabelSize, connectorPolyline, DEFAULT_CONNECTOR_LABEL_POSITION, type Point, type SketchElement } from '@/domain';

/**
 * Where the text of a connector is drawn is decided in the domain (`domain/connector-label.ts`), so the SVG export
 * draws it where the canvas does. This module adds what only the canvas needs: writing a position and finding the
 * position under the pointer.
 */
export { CONNECTOR_LABEL_PLACEMENT_KEY, CONNECTOR_LABEL_POSITION_KEY, connectorLabelCentre, connectorLabelLines, connectorLabelPlacement, connectorLabelPosition, connectorLabelSize, connectorPolyline, DEFAULT_CONNECTOR_LABEL_POSITION, pointOnConnector, type ConnectorLabelPlacement } from '@/domain';

type Routed = Pick<SketchElement, 'points' | 'connectorRouting' | 'from' | 'to'>;
type Labelled = Routed & Pick<SketchElement, 'metadata' | 'text' | 'style'>;

/** The metadata value for a position; three decimals are finer than a pixel on any realistic connector. */
export function formatConnectorLabelPosition(position: number): string {
  return String(Math.round(Math.max(0, Math.min(1, position)) * 1000) / 1000);
}

/** The share of the connector's length that is nearest to a point given in element-local coordinates. */
export function nearestConnectorPosition(element: Routed, point: Point): number {
  const line = connectorPolyline(element);
  if (line.length < 2) return DEFAULT_CONNECTOR_LABEL_POSITION;
  const lengths = line.slice(1).map((entry, index) => Math.hypot(entry.x - line[index]!.x, entry.y - line[index]!.y));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (total <= 0) return DEFAULT_CONNECTOR_LABEL_POSITION;
  let best = { distance: Number.POSITIVE_INFINITY, along: 0 };
  let travelled = 0;
  for (let index = 0; index < lengths.length; index += 1) {
    const from = line[index]!;
    const to = line[index + 1]!;
    const length = lengths[index]!;
    const share = length > 0 ? Math.max(0, Math.min(1, ((point.x - from.x) * (to.x - from.x) + (point.y - from.y) * (to.y - from.y)) / (length * length))) : 0;
    const distance = Math.hypot(point.x - (from.x + (to.x - from.x) * share), point.y - (from.y + (to.y - from.y) * share));
    if (distance < best.distance) best = { distance, along: travelled + length * share };
    travelled += length;
  }
  return best.along / total;
}

/** How far below the point on the line the grip of the text sits (before the grip's own screen distance). */
export function connectorLabelGripDrop(element: Labelled): number {
  return connectorLabelPlacement(element) === 'on' ? connectorLabelSize(element.text, element.style.fontSize).height / 2 : 0;
}

/**
 * The area the text of a connector covers, in element-local coordinates, or null for a connector without text
 * (#320). The text is part of the connector: a click on it reaches the connector, also where the text is wider
 * or taller than the line is near.
 */
export function connectorLabelBox(element: Labelled & Pick<SketchElement, 'kind'>): { x: number; y: number; width: number; height: number } | null {
  if (element.kind !== 'connector' || !element.text?.trim()) return null;
  const size = connectorLabelSize(element.text, element.style.fontSize);
  const centre = connectorLabelCentre(element);
  return { x: centre.x - size.width / 2, y: centre.y - size.height / 2, width: size.width, height: size.height };
}
/** Whether a point in element-local coordinates lies on the text of the connector. */
export function overConnectorLabel(element: Labelled & Pick<SketchElement, 'kind'>, point: Point): boolean {
  const box = connectorLabelBox(element);
  return Boolean(box) && point.x >= box!.x && point.x <= box!.x + box!.width && point.y >= box!.y && point.y <= box!.y + box!.height;
}
