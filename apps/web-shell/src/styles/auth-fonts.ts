export interface DeterministicFontToken {
  variable: string;
  className: string;
  style: {
    fontFamily: string;
  };
}

/**
 * Deterministic font tokens replacing build-time `next/font/google` network fetches
 * so CI and Docker builds remain 100% offline-reproducible and immune to Google Fonts outages.
 */
export const archivo: DeterministicFontToken = {
  variable: 'cc-font-archivo',
  className: 'font-auth-sans',
  style: {
    fontFamily: "'Archivo', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  },
};

export const instrumentSerif: DeterministicFontToken = {
  variable: 'cc-font-instrument-serif',
  className: 'font-auth-serif-italic',
  style: {
    fontFamily: "'Instrument Serif', Georgia, 'Times New Roman', serif",
  },
};
