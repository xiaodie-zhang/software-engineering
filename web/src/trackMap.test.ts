import { describe, expect, it } from 'vitest';
import { trackGeometry } from './trackMap';

describe('trackGeometry', () => {
  it('少于两个点返回 null', () => {
    expect(trackGeometry([], 800, 400, 24)).toBeNull();
    expect(trackGeometry([{ x: 0, y: 0 }], 800, 400, 24)).toBeNull();
  });

  it('所有点重合时返回 null', () => {
    expect(trackGeometry([{ x: 5, y: 5 }, { x: 5, y: 5 }], 800, 400, 24)).toBeNull();
  });

  it('等比例缩放并居中', () => {
    const geo = trackGeometry(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ],
      800,
      400,
      24,
    );
    expect(geo).not.toBeNull();
    expect(geo!.polyline).toBe('224,376 576,376 576,24 224,24');
    expect(geo!.start).toEqual({ x: 224, y: 376 });
  });

  it('翻转 y 轴：原始 y 越大越靠上', () => {
    const geo = trackGeometry([{ x: 0, y: 0 }, { x: 0, y: 100 }], 800, 400, 24);
    expect(geo!.polyline).toBe('400,376 400,24');
  });
});
