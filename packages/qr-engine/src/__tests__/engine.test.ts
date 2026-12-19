import { describe, expect, it } from 'vitest';
import { createQrMatrix } from '../matrix';
import { escapeXml, renderQrSvg } from '../svg';
import { DEFAULT_DESIGN } from '@qrmaster/core';

describe('createQrMatrix', () => {
  it('builds a square boolean matrix', () => {
    const matrix = createQrMatrix('https://example.com', 'M');
    expect(matrix.size).toBeGreaterThanOrEqual(21);
    expect(matrix.modules).toHaveLength(matrix.size);
    expect(matrix.modules[0]).toHaveLength(matrix.size);
    // Finder pattern top-left corner is always dark
    expect(matrix.modules[0]![0]).toBe(true);
    expect(matrix.version).toBeGreaterThanOrEqual(1);
  });

  it('handles unicode and Arabic content', () => {
    const latin = createQrMatrix('hello', 'M');
    const arabic = createQrMatrix('مرحبًا بكم في QR Master — قائمة المطعم', 'M');
    expect(arabic.size).toBeGreaterThanOrEqual(latin.size);
  });

  it('grows denser at higher error correction', () => {
    const text = 'https://example.com/some/reasonably/long/path?with=params&and=more';
    const low = createQrMatrix(text, 'L');
    const high = createQrMatrix(text, 'H');
    expect(high.size).toBeGreaterThanOrEqual(low.size);
  });

  it('throws on empty content', () => {
    expect(() => createQrMatrix('', 'M')).toThrow(/empty/);
  });

  it('throws a descriptive error when data exceeds QR capacity', () => {
    expect(() => createQrMatrix('x'.repeat(8000), 'H')).toThrow(/Unable to encode/);
  });
});

describe('renderQrSvg', () => {
  const base = renderQrSvg('https://example.com', DEFAULT_DESIGN);

  it('renders a standalone SVG with explicit dimensions', () => {
    expect(base.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(base.svg.endsWith('</svg>')).toBe(true);
    expect(base.svg).toContain('width="1024" height="1024"');
    expect(base.svg).toContain('viewBox="0 0 1024 1024"');
    expect(base.width).toBe(1024);
    expect(base.height).toBe(1024);
  });

  it('includes background, data modules and three eyes', () => {
    expect(base.svg).toContain('<rect width="1024" height="1024" fill="#ffffff"/>');
    expect((base.svg.match(/<circle/g) ?? []).length + (base.svg.match(/<rect x=/g) ?? []).length).toBeGreaterThan(20);
  });

  it('renders every dot style without throwing', () => {
    for (const dotStyle of ['square', 'rounded', 'dots', 'classy', 'diamond'] as const) {
      const out = renderQrSvg('data', { ...DEFAULT_DESIGN, dotStyle, size: 256 });
      expect(out.svg).toContain('</svg>');
    }
  });

  it('renders every eye and frame style', () => {
    for (const eyeStyle of ['square', 'rounded', 'circle', 'leaf'] as const) {
      for (const frame of ['none', 'simple', 'rounded', 'bottom-label', 'top-label', 'badge'] as const) {
        const out = renderQrSvg('data', { ...DEFAULT_DESIGN, eyeStyle, frame, label: 'Scan me', size: 300 });
        expect(out.svg).toContain('</svg>');
      }
    }
  });

  it('adds a label bar and increases the height for label frames', () => {
    const out = renderQrSvg('https://example.com', {
      ...DEFAULT_DESIGN,
      frame: 'bottom-label',
      label: 'Scan me',
      size: 500,
    });
    expect(out.width).toBe(500);
    expect(out.height).toBe(600);
    expect(out.svg).toContain('>Scan me</text>');
  });

  it('escapes label text to prevent SVG/XML injection', () => {
    const out = renderQrSvg('https://example.com', {
      ...DEFAULT_DESIGN,
      frame: 'badge',
      label: '<script>alert("x")</script> & stuff',
      size: 400,
    });
    expect(out.svg).not.toContain('<script>');
    expect(out.svg).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; stuff');
  });

  it('renders Arabic labels correctly', () => {
    const out = renderQrSvg('https://example.com', {
      ...DEFAULT_DESIGN,
      frame: 'bottom-label',
      label: 'امسحني',
      size: 400,
    });
    expect(out.svg).toContain('>امسحني</text>');
  });

  it('supports gradients', () => {
    const linear = renderQrSvg('abc', { ...DEFAULT_DESIGN, useGradient: true, gradientType: 'linear' });
    expect(linear.svg).toContain('<linearGradient id="qrm-grad"');
    expect(linear.svg).toContain('fill="url(#qrm-grad)"');
    const radial = renderQrSvg('abc', { ...DEFAULT_DESIGN, useGradient: true, gradientType: 'radial' });
    expect(radial.svg).toContain('<radialGradient id="qrm-grad"');
  });

  it('ignores unsafe logo data URLs', () => {
    const out = renderQrSvg('abc', {
      ...DEFAULT_DESIGN,
      logoDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      size: 300,
    });
    expect(out.svg).not.toContain('<image');
    expect(out.svg).not.toContain('svg+xml');
  });

  it('embeds a valid png logo with a backing plate', () => {
    const out = renderQrSvg('abc', {
      ...DEFAULT_DESIGN,
      logoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      size: 300,
    });
    expect(out.svg).toContain('<image href="data:image/png;base64,iVBORw0KGgo="');
    expect(out.svg).toContain('clip-path="url(#qrm-logo-clip)"');
  });

  it('supports transparent backgrounds', () => {
    const out = renderQrSvg('abc', { ...DEFAULT_DESIGN, transparentBg: true, size: 256 });
    // No full-canvas background plate (eye cut-outs still use the light background colour on purpose)
    expect(out.svg).not.toContain('<rect width="256" height="256" fill="#ffffff"/>');
  });

  it('escapeXml handles all five XML entities', () => {
    expect(escapeXml(`<&>"'`)).toBe('&lt;&amp;&gt;&quot;&apos;');
  });
});
