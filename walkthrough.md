# Verification & Walkthrough Report — ORBITLAB

## Security Summary

The ORBITLAB server (`server.ts`) and simulation validation pipeline (`server/simulation.ts`, `server/experiments.ts`) were audited and hardened across input handling, request parsing, payload limits, error exposure, and transport headers:

- **Strict Input Parsing & Type Guards**: All POST endpoints (`/api/calculator/reduced-mass`, `/api/simulation/two-body`, `/api/simulation/reduced-mass`, `/api/simulation/preset`, `/api/simulation/compare`, and `/api/experiments/:experimentId/run`) validate that the incoming body (and `parameters` map for experiments) is a plain non-array JSON object. Numeric inputs undergo strict digit normalization and scientific-notation float validation, rejecting booleans, arrays, hex strings, empty strings, `NaN`, and `Infinity` with HTTP `422` (`SimulationError` / `ExperimentError`).
- **Floating-Point & Resource Exhaustion Bounds**:
  - Mass, separation, speed, and step sweeps are bounded (`MIN_STEPS = 20`, `MAX_STEPS = 400,000`, `sampleLimit` clamped to `[2, 10,000]`, experiment sweep points `[2, 500]`, speed ratio `<= 25`, and IEEE-754 finiteness checks on `G*(m1+m2)`, initial energy, angular momentum, and unit-converted calculator masses).
- **Malformed JSON, Payload Limits & API Fallbacks**:
  - JSON parsing limit is capped at `256kb`, returning structured `400 { error: 'invalid_json' }` or `413 { error: 'payload_too_large' }` responses without leaking stack traces.
  - Unknown `/api/*` routes explicitly return JSON `404 { error: 'not_found' }` before the SPA fallback so API errors never render HTML `200` pages.
- **Security Headers & Safe Client State**:
  - Disabled `X-Powered-By` and added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()` while preserving preview iframe compatibility.
  - Client scenario JSON import validates structure, types, positivity, and step/collision bounds strictly in memory before dispatching to the simulation API, with no raw HTML injection or client secret storage.

## PoC Verification

All checks were executed directly against the running Express/Vite server (`http://127.0.0.1:3000`) and headless Chromium:

1. **Automated Scientific Audit (`npm run final:audit`)**:
   - Result: **80 total checks | 79 PASS | 0 FAIL | 1 UNSUPPORTED (`orb-three-body`)** in `837.9 ms`.
   - Verified analytical orbit matches (`err <= 8.30e-12` elliptic Kepler, `2.55e-14` hyperbolic, `8.69e-14` parabolic Barker), collision surface contact precision (`4.997e-12` direct, `1.848e-12` oblique), convergence orders (`Euler 0.967`, `Symplectic Euler 0.982`, `Verlet 2.000`, `Leapfrog 2.000`, `RK4 4.073`), and Solar–Earth 1-year closure (`6.87e-12`).
2. **Live HTTP API & Security Matrix**:
   - Verified `X-Content-Type-Options: nosniff` present and `X-Powered-By` removed.
   - Verified Arabic numeral parsing (`٥٫٩٧٢٢e٢٤`) returns HTTP `200`, negative/overflow SI masses return HTTP `422`, array request bodies return HTTP `422`, malformed JSON returns HTTP `400`, extreme experiment sweeps (`speedMax: 999`) return HTTP `422`, unknown `/api/does-not-exist` returns JSON HTTP `404`, and `12` concurrent preset simulations complete in `432.3 ms` with zero errors.
3. **Browser End-to-End & Responsive Verification (Playwright Headless Chromium)**:
   - Tested all 9 routes (`/`, `/theory`, `/calculator`, `/simulation`, `/compare`, `/experiments`, `/analysis`, `/verification`, `/documentation`) at `1440×900`, `768×1024`, and `360×740`: **0 console errors, 0 uncaught page errors, 0 API 5xx errors, and 0 horizontal overflow**.
   - Verified interactive Clear -> custom numeric entry -> collision radius stop (`r = 5.00000e+10 m`) -> 2D Plotly view -> 3D WebGL view transitions and Arabic-numeral Calculator flow end-to-end.
4. **Build & Static Checks**:
   - `compile_applet` (`vite build`): succeeded.
   - `lint_applet` (`oxlint frontend/src`): 0 warnings, 0 errors across 25 files.
   - `npx tsc --noEmit -p frontend/tsconfig.app.json`: exited with code 0.
