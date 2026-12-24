// Loaded with `node --import` into the LOCAL FIXTURE SERVER only. Production never loads this file.
// Freezes Date so countdowns, quiz timers and "edited" dates render the same on every run. setTimeout keeps working.
const FIXED = Number(process.env.BB_FIXED_NOW ?? Date.UTC(2027, 0, 15, 14, 0, 0));
const Real = Date;
globalThis.Date = class extends Real {
  constructor(...a) { if (a.length) super(...a); else super(FIXED); }
  static now() { return FIXED; }
};
