import { runFullAudit } from '../server/audit.ts';

const report = runFullAudit();

console.log('=== ORBITLAB SCIENTIFIC AUDIT ===');
console.log(
  `Total: ${report.summary.total} | PASS: ${report.summary.passed} | FAIL: ${report.summary.failed} | UNSUPPORTED: ${report.summary.unsupported} | Duration: ${report.durationMs.toFixed(1)} ms`,
);
console.log('\nHighlights:', JSON.stringify(report.highlights, null, 2));

console.log('\n--- Detailed Test Results ---');
for (const t of report.tests) {
  const errStr = t.relativeError !== null ? `${t.relativeError.toExponential(3)} (${t.errorType})` : '-';
  console.log(`[${t.status}] ${t.id} | ${t.category} | err=${errStr} | tol=${t.tolerance} | calc=${t.calculated}`);
  if (t.status === 'FAIL' && t.failureReason) {
    console.log(`   REASON: ${t.failureReason}`);
  }
}

if (report.summary.failed > 0) {
  process.exit(1);
}
