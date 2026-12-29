export interface CanvasThemePalette {
  surfaceBase: string;
  surfaceRaised: string;
  surfaceSunken: string;
  surfaceOverlay: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  borderStrong: string;
  borderDefault: string;
  borderSubtle: string;
  accentPrimary: string;
  accentSecondary: string;
  accentTertiary: string;
  intentInfo: string;
  intentSuccess: string;
  intentWarning: string;
  intentDanger: string;
  paletteRed: string;
  paletteOrange: string;
  paletteYellow: string;
  paletteGreen: string;
  paletteTeal: string;
  paletteCyan: string;
  paletteBlue: string;
  paletteViolet: string;
  palettePink: string;
}

function readToken(styles: CSSStyleDeclaration, name: string, fallback: string): string {
  const value = styles.getPropertyValue(name).trim();
  return value || fallback;
}

/**
 * Reads the active @rtkelly-labs/design-system CSS custom properties directly from
 * documentElement so the Canvas 2D renderer stays 100% theme-driven (midnight & sketch)
 * without a single hardcoded colour literal.
 */
export function readCanvasThemePalette(): CanvasThemePalette {
  const styles = window.getComputedStyle(document.documentElement);
  const base = readToken(styles, '--ds-surface-base', 'Canvas');
  const raised = readToken(styles, '--ds-surface-raised', base);
  const sunken = readToken(styles, '--ds-surface-sunken', base);
  const textPrimary = readToken(styles, '--ds-text-primary', 'CanvasText');
  const borderStrong = readToken(styles, '--ds-border-strong', textPrimary);
  const accentPrimary = readToken(styles, '--ds-accent-primary', textPrimary);

  return {
    surfaceBase: base,
    surfaceRaised: raised,
    surfaceSunken: sunken,
    surfaceOverlay: readToken(styles, '--ds-surface-overlay', raised),
    textPrimary,
    textSecondary: readToken(styles, '--ds-text-secondary', textPrimary),
    textMuted: readToken(styles, '--ds-text-muted', textPrimary),
    textInverse: readToken(styles, '--ds-text-inverse', base),
    borderStrong,
    borderDefault: readToken(styles, '--ds-border-default', borderStrong),
    borderSubtle: readToken(styles, '--ds-border-subtle', borderStrong),
    accentPrimary,
    accentSecondary: readToken(styles, '--ds-accent-secondary', accentPrimary),
    accentTertiary: readToken(styles, '--ds-accent-tertiary', accentPrimary),
    intentInfo: readToken(styles, '--ds-intent-info', accentPrimary),
    intentSuccess: readToken(styles, '--ds-intent-success', accentPrimary),
    intentWarning: readToken(styles, '--ds-intent-warning', accentPrimary),
    intentDanger: readToken(styles, '--ds-intent-danger', accentPrimary),
    paletteRed: readToken(styles, '--ds-palette-red', accentPrimary),
    paletteOrange: readToken(styles, '--ds-palette-orange', accentPrimary),
    paletteYellow: readToken(styles, '--ds-palette-yellow', accentPrimary),
    paletteGreen: readToken(styles, '--ds-palette-green', accentPrimary),
    paletteTeal: readToken(styles, '--ds-palette-teal', accentPrimary),
    paletteCyan: readToken(styles, '--ds-palette-cyan', accentPrimary),
    paletteBlue: readToken(styles, '--ds-palette-blue', accentPrimary),
    paletteViolet: readToken(styles, '--ds-palette-violet', accentPrimary),
    palettePink: readToken(styles, '--ds-palette-pink', accentPrimary),
  };
}
