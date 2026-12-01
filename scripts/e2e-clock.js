// scripts/e2e-clock.js — tests only: moves this process's clock on by
// E2E_SHIFT_DAYS whole days, so an end-to-end test can run "as if" it were
// another weekday (the outreach calendar is Tue–Thu, and a test started on a
// Monday otherwise never sees a day gone by). Loaded with NODE_OPTIONS=
// --require into the local `next dev` a test starts — never the real site.
//   E2E_SHIFT_DAYS=2 E2E_DATABASE_URL=$(bash scripts/e2e-postgres.sh) node scripts/test-outreach-days-e2e.js
const days = Number(process.env.E2E_SHIFT_DAYS || 0);
if (days) {
  const Real = Date;
  const off = Math.round(days) * 864e5;
  function Shifted(...a) {
    if (!new.target) return new Real(Real.now() + off).toString();
    return Reflect.construct(Real, a.length ? a : [Real.now() + off], new.target);
  }
  Shifted.prototype = Real.prototype;
  Object.setPrototypeOf(Shifted, Real);
  Shifted.now = () => Real.now() + off;
  globalThis.Date = Shifted;
}
