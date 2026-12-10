import { getStandardWorkDaysInMonth } from "../src/utils/dates.js";

function assertEq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }
}

const cases = [
  { year: 2026, month: 2, want: 24, label: "Feb 2026 (28 days, 4 Sundays)" },
  { year: 2024, month: 2, want: 25, label: "Feb 2024 leap (29 days, 4 Sundays)" },
  { year: 2026, month: 4, want: 26, label: "Apr 2026 (30 days, 4 Sundays)" },
  { year: 2026, month: 5, want: 26, label: "May 2026 (31 days, 5 Sundays)" },
  { year: 2026, month: 7, want: 27, label: "Jul 2026 (31 days, 4 Sundays)" },
  { year: 2026, month: 11, want: 25, label: "Nov 2026 (30 days, 5 Sundays)" },
  { year: 2026, month: 12, want: 27, label: "Dec 2026 (31 days, 4 Sundays)" },
  { year: null, month: null, want: 26, label: "Fallback for invalid input" },
];

for (const c of cases) {
  assertEq(getStandardWorkDaysInMonth(c.year, c.month), c.want, c.label);
}

console.log(`PASS: ${cases.length} payroll-rules checks passed.`);
