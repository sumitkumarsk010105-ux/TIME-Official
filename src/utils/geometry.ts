// Circular Radial Chart Geometry Utilities

export interface AnnularSectorCoords {
  path: string;
  midAngle: number;
  centerPos: { x: number; y: number };
}

export function polarToCartesian(
  centerX: number,
  centerY: number,
  radius: number,
  angleInRadians: number
): { x: number; y: number } {
  return {
    x: centerX + radius * Math.cos(angleInRadians),
    y: centerY + radius * Math.sin(angleInRadians),
  };
}

export function describeAnnularSector(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startAngle: number,
  endAngle: number
): AnnularSectorCoords {
  const p1Out = polarToCartesian(cx, cy, rOuter, startAngle);
  const p2Out = polarToCartesian(cx, cy, rOuter, endAngle);
  const p2In = polarToCartesian(cx, cy, rInner, endAngle);
  const p1In = polarToCartesian(cx, cy, rInner, startAngle);

  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;

  const path = [
    `M ${p1Out.x} ${p1Out.y}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2Out.x} ${p2Out.y}`,
    `L ${p2In.x} ${p2In.y}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p1In.x} ${p1In.y}`,
    'Z',
  ].join(' ');

  const midAngle = (startAngle + endAngle) / 2;
  const midRadius = (rInner + rOuter) / 2;
  const centerPos = polarToCartesian(cx, cy, midRadius, midAngle);

  return { path, midAngle, centerPos };
}
