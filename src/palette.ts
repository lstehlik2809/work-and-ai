// People Analytics chart tokens shared by the UI, SVG and PDF exports.
export const PA = {
  ink: '#182F3B', petrol: '#155D73', slate: '#587187',
  green: '#006D59', rust: '#AD491C', purple: '#69479B',
  text: '#354C5B', muted: '#435969', subtitle: '#395160',
  grid: '#DFE6EA', band: '#C8E1EB', mid: '#81B3C5', context: '#94B9C9',
  pale: '#EBF3F6', paper: '#FFFFFF',
} as const;

export function applyPalette() {
  for (const [name, value] of Object.entries(PA)) {
    document.documentElement.style.setProperty(`--${name}`, value);
  }
}

export function growthColor(value: number | null) {
  if (!value) return PA.ink;
  return value > 0 ? PA.green : PA.rust;
}

// Keep small text above 4.5:1 by switching from mid/ink to slate/paper
// at the midpoint. The legend uses the same two ranges and stops.
export function familyShareStyle(share: number) {
  const dark = share >= 50;
  const [start, end] = dark ? [PA.slate, PA.petrol] : [PA.pale, PA.mid];
  const weight = (share - (dark ? 50 : 0)) * 2;
  return {
    background: `color-mix(in srgb, ${end} ${weight}%, ${start})`,
    color: dark ? PA.paper : PA.ink,
  };
}
