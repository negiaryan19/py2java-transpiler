/** Real CPython 3 execution through the remote Wandbox API. */

const WANDBOX_URL = 'https://wandbox.org/api/compile.json';
const PYTHON_COMPILER = 'cpython-3.13.18';

export async function runPythonInSandbox(pythonCode, { stdin = '', fetchImpl = fetch, timeoutMs = 15000 } = {}) {
  if (typeof pythonCode !== 'string' || !pythonCode.trim()) {
    return {
      ok: false,
      exitCode: 1,
      stdout: '',
      stderr: 'Python code is empty.',
      sandboxUnavailable: false,
      runtime: 'CPython 3.13',
      executionTimeMs: 0,
    };
  }

  const start = performance.now();
  try {
    const res = await fetchImpl(WANDBOX_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compiler: PYTHON_COMPILER,
        code: pythonCode,
        ...(typeof stdin === 'string' && stdin.length > 0 ? { stdin } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const elapsed = Math.max(1, Math.round(performance.now() - start));
    if (!res.ok) {
      return {
        ok: false,
        exitCode: 1,
        stdout: '',
        stderr: `Python sandbox service returned HTTP ${res.status}`,
        sandboxUnavailable: true,
        runtime: 'CPython 3.13',
        executionTimeMs: elapsed,
      };
    }

    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return {
        ok: false,
        exitCode: 1,
        stdout: '',
        stderr: 'Python sandbox returned malformed response.',
        sandboxUnavailable: true,
        runtime: 'CPython 3.13 (Wandbox)',
        timingType: 'provider_round_trip_ms',
        executionTimeMs: elapsed,
      };
    }

    const hasStatusField = data.status !== undefined && data.status !== null && String(data.status).trim() !== '';
    const stdout = typeof data.program_output === 'string' ? data.program_output.trimEnd() : '';
    const stderr = (
      (typeof data.program_error === 'string' ? data.program_error : '') ||
      (typeof data.compiler_error === 'string' ? data.compiler_error : '')
    ).trimEnd();

    if (!hasStatusField && !stdout && !stderr) {
      return {
        ok: false,
        exitCode: 1,
        stdout: '',
        stderr: 'Python sandbox omitted exit status and output.',
        sandboxUnavailable: true,
        runtime: 'CPython 3.13 (Wandbox)',
        timingType: 'provider_round_trip_ms',
        executionTimeMs: elapsed,
      };
    }

    const parsedCode = hasStatusField ? Number.parseInt(String(data.status), 10) : 1;
    const exitCode = Number.isNaN(parsedCode) ? 1 : parsedCode;

    return {
      ok: exitCode === 0,
      exitCode,
      stdout,
      stderr,
      sandboxUnavailable: false,
      runtime: 'CPython 3.13 (Wandbox)',
      executionProvider: 'wandbox_remote',
      timingType: 'provider_round_trip_ms',
      executionTimeMs: elapsed,
    };
  } catch (err) {
    const elapsed = Math.max(1, Math.round(performance.now() - start));
    return {
      ok: false,
      exitCode: 1,
      stdout: '',
      stderr: err?.name === 'TimeoutError'
        ? 'Python sandbox execution timed out (15s limit).'
        : `Python sandbox unreachable: ${err?.message || 'Unknown error'}`,
      sandboxUnavailable: true,
      runtime: 'CPython 3.13',
      executionTimeMs: elapsed,
    };
  }
}
