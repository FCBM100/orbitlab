export const G_SI = 6.67430e-11;
export const AU = 1.495978707e11;
export const DAY = 86400.0;
export const YEAR = 365.25 * DAY;
export const M_SUN = 1.98847e30;
export const M_EARTH = 5.9722e24;
export const M_MOON = 7.342e22;

export const MASS_UNITS: Record<string, number> = {
  kg: 1.0,
  g: 1.0e-3,
  earth: M_EARTH,
  solar: M_SUN,
};

export const LENGTH_UNITS: Record<string, number> = {
  m: 1.0,
  km: 1.0e3,
  au: AU,
};

export const TIME_UNITS: Record<string, number> = {
  s: 1.0,
  min: 60.0,
  h: 3600.0,
  day: DAY,
  year: YEAR,
};
