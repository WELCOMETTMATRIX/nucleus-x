// Educational 0-D fusion plasma model. Pure TS, no React/three.
export const KEV_J = 1.602176634e-16; // J per keV
export const MU0 = 4e-7 * Math.PI;
export const E_FUS_J = 17.6e3 * KEV_J; // D-T fusion energy 17.6 MeV
export const KELVIN_PER_KEV = 1.160451812e7;

/** Bosch-Hale (1992) D-T reactivity <σv> in m^3/s. T in keV (valid 0.2–100 keV). */
export function dtReactivity(TkeV: number): number {
  const T = Math.min(Math.max(TkeV, 0.2), 100);
  const BG = 34.3827, mrc2 = 1124656;
  const C1 = 1.17302e-9, C2 = 1.51361e-2, C3 = 7.51886e-2, C4 = 4.60643e-3, C5 = 1.35e-2, C6 = -1.0675e-4, C7 = 1.366e-5;
  const theta = T / (1 - (T * (C2 + T * (C4 + T * C6))) / (1 + T * (C3 + T * (C5 + T * C7))));
  const xi = Math.cbrt((BG * BG) / (4 * theta));
  const sv = C1 * theta * Math.sqrt(xi / (mrc2 * T * T * T)) * Math.exp(-3 * xi); // cm^3/s
  return sv * 1e-6;
}

export interface Params {
  TkeV: number;      // initial ion temperature
  n20: number;       // density, 1e20 m^-3
  B: number;         // toroidal field, T
  tauE: number;      // energy confinement time, s
  Pheat: number;     // external heating, MW
  volume: number;    // plasma volume m^3
  duration: number;  // s
  geometry?: { R: number; A: number; kappa: number; Ip: number };
}

export const DEFAULTS: Params = { TkeV: 10, n20: 1.0, B: 5.3, tauE: 3.0, Pheat: 50, volume: 830, duration: 20 };

export interface Snapshot {
  t: number; TkeV: number; n20: number; pressureKPa: number; beta: number;
  Pfus: number; Palpha: number; Pbrem: number; Ploss: number; Q: number; tripleProduct: number; rate: number;
  tauE: number; residual: number;
}

/** IPB98(y,2), deuterium-tritium mass 2.5 amu; power MW, density 10^19 m^-3. */
export function tauIPB98(Ip: number, B: number, P: number, n19: number, R: number, eps: number, kappa: number) {
  return 0.0562 * Ip ** 0.93 * B ** 0.15 * Math.max(P, 0.5) ** -0.69 * n19 ** 0.41 * 2.5 ** 0.19 * R ** 1.97 * eps ** 0.58 * kappa ** 0.78;
}

/** Instantaneous derived quantities. Equal D/T mix, n_e = n. */
export function derive(t: number, TkeV: number, p: Params): Snapshot {
  const n = p.n20 * 1e20;
  const sv = dtReactivity(TkeV);
  const rate = (n / 2) * (n / 2) * sv; // reactions /m^3/s
  const PfusDens = rate * E_FUS_J;
  const Pfus = (PfusDens * p.volume) / 1e6;
  const Palpha = Pfus / 5;
  // Hydrogenic bremsstrahlung coefficient takes electron temperature in eV, not keV.
  const Pbrem = (5.35e-37 * n * n * Math.sqrt(TkeV * 1000) * p.volume) / 1e6;
  const g = p.geometry;
  const tauE = g ? tauIPB98(g.Ip, p.B, p.Pheat + Palpha - Pbrem, p.n20 * 10, g.R, 1 / g.A, g.kappa) : p.tauE;
  const W = 3 * n * TkeV * KEV_J * p.volume; // J
  const Ploss = W / tauE / 1e6;
  const pressure = 2 * n * TkeV * KEV_J; // Pa
  const beta = pressure / (p.B * p.B / (2 * MU0));
  return {
    t, TkeV, n20: p.n20, pressureKPa: pressure / 1e3, beta,
    Pfus, Palpha, Pbrem, Ploss, Q: p.Pheat > 0 ? Pfus / p.Pheat : Infinity,
    tripleProduct: n * TkeV * tauE, rate, tauE,
    residual: Math.abs(p.Pheat + Palpha - Ploss - Pbrem) / Math.max(p.Pheat + Palpha, 0.5),
  };
}

/** One RK4 step of dW/dt = Pheat + Palpha - W/τE - Pbrem (density fixed). */
export function step(TkeV: number, p: Params, dt: number): number {
  const n = p.n20 * 1e20;
  const f = (T: number) => {
    const s = derive(0, Math.max(T, 0.05), p);
    const dWdt = (p.Pheat + s.Palpha - s.Ploss - s.Pbrem) * 1e6;
    return dWdt / (3 * n * KEV_J * p.volume);
  };
  const k1 = f(TkeV), k2 = f(TkeV + (dt / 2) * k1), k3 = f(TkeV + (dt / 2) * k2), k4 = f(TkeV + dt * k3);
  return Math.min(Math.max(TkeV + (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4), 0.2), 100);
}

/** Lawson ignition threshold n·T·τE for D-T (~3e21 keV·s/m^3). */
export const IGNITION_TRIPLE = 3e21;
