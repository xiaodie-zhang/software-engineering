export interface TrackPoint {
  x: number;
  y: number;
}

export interface TrackGeometry {
  polyline: string;
  start: { x: number; y: number };
}

export function trackGeometry(
  points: TrackPoint[],
  width: number,
  height: number,
  padding: number,
): TrackGeometry | null {
  if (points.length < 2) return null;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const dx = maxX - minX;
  const dy = maxY - minY;
  if (dx === 0 && dy === 0) return null;

  const availableW = width - padding * 2;
  const availableH = height - padding * 2;
  const scale = Math.min(dx > 0 ? availableW / dx : Infinity, dy > 0 ? availableH / dy : Infinity);
  const drawW = dx * scale;
  const drawH = dy * scale;
  const offsetX = padding + (availableW - drawW) / 2;
  const offsetY = padding + (availableH - drawH) / 2;

  const round = (n: number) => Math.round(n * 100) / 100;
  const map = (p: TrackPoint) => ({
    x: round(offsetX + (p.x - minX) * scale),
    y: round(offsetY + (maxY - p.y) * scale),
  });

  const mapped = points.map(map);
  return {
    polyline: mapped.map((p) => `${p.x},${p.y}`).join(' '),
    start: mapped[0],
  };
}
