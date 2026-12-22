/**
 * The error to show from `Promise.allSettled` over pipes and child programs. A program that
 * stops early (age with a wrong key) breaks the pipe into it: the EPIPE comes first and hides
 * the real reason, so an error of a program wins over a pipe error.
 */
export function firstCause(results) {
  const errors = results
    .filter(r => r.status === 'rejected')
    .map(r => r.reason);
  return (
    errors.find(
      e => e?.code !== 'EPIPE' && e?.code !== 'ERR_STREAM_PREMATURE_CLOSE',
    ) ??
    errors[0] ??
    null
  );
}
