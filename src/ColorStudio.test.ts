import { describe, expect, it } from 'vitest';
import { hslToRgb, hsvToRgb, parseHex, rgbToHsv, toHex } from './ColorStudio';

describe('colour conversion', () => {
  it('converts primary HSV colours to RGB', () => {
    expect(hsvToRgb(0, 1, 1)).toEqual([255, 0, 0]);
    expect(hsvToRgb(120, 1, 1)).toEqual([0, 255, 0]);
    expect(hsvToRgb(240, 1, 1)).toEqual([0, 0, 255]);
  });

  it('round-trips RGB primary colours through HSV', () => {
    expect(rgbToHsv(255, 0, 0)).toEqual([0, 1, 1]);
    expect(rgbToHsv(0, 255, 0)).toEqual([120, 1, 1]);
    expect(rgbToHsv(0, 0, 255)).toEqual([240, 1, 1]);
  });

  it('parses short and full hex values and formats RGB safely', () => {
    expect(parseHex('#abc')).toEqual([170, 187, 204]);
    expect(parseHex('#12abef')).toEqual([18, 171, 239]);
    expect(parseHex('#xyz')).toBeNull();
    expect(toHex(255, 128, 0)).toBe('#ff8000');
  });

  it('converts HSL primaries correctly', () => {
    expect(hslToRgb(0, 1, 0.5)).toEqual([255, 0, 0]);
    expect(hslToRgb(120, 1, 0.5)).toEqual([0, 255, 0]);
    expect(hslToRgb(240, 1, 0.5)).toEqual([0, 0, 255]);
  });
});
