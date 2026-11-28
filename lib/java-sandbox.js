/**
 * Real Java Execution Sandbox using OpenJDK 21 via Wandbox compile & run API.
 */

const WANDBOX_URL = 'https://wandbox.org/api/compile.json';
const DEFAULT_COMPILER = 'openjdk-jdk-21+35';

/**
 * Normalizes generated Java code for single-file execution in Wandbox (prog.java):
 * removes `package ...;` declarations and converts `public class` to package-private `class`
 * so `javac prog.java` succeeds regardless of class name.
 */
export function prepareJavaForSandbox(javaCode) {
  if (typeof javaCode !== 'string') return '';
  return javaCode
    .replace(/^\s*package\s+[a-zA-Z0-9_.]+\s*;\s*\n?/gm, '')
    .replace(/\bpublic\s+(final\s+|abstract\s+)?class\s+/g, '$1class ')
    .trim();
}

export async function runJavaInSandbox(javaCode, { stdin = '', fetchImpl = fetch, timeoutMs = 25000 } = {}) {
  const prepared = prepareJavaForSandbox(javaCode);
  if (!prepared) {
    return {
      ok: false,
      exitCode: 1,
      stdout: '',
      stderr: '',
      compilerError: 'Java code is empty.',
      sandboxUnavailable: false,
      compiler: 'OpenJDK 21',
      executionTimeMs: 0,
    };
  }

  const start = performance.now();
  try {
    const res = await fetchImpl(WANDBOX_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        compiler: DEFAULT_COMPILER,
        code: prepared,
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
        stderr: '',
        compilerError: `Sandbox service returned HTTP ${res.status}`,
        sandboxUnavailable: true,
        compiler: 'OpenJDK 21',
        executionTimeMs: elapsed,
      };
    }

    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return {
        ok: false,
        exitCode: 1,
        stdout: '',
        stderr: '',
        compilerError: 'Java sandbox returned malformed JSON response.',
        sandboxUnavailable: true,
        compiler: 'OpenJDK 21 (Wandbox)',
        timingType: 'provider_round_trip_ms',
        executionTimeMs: elapsed,
      };
    }

    const hasStatusField = data.status !== undefined && data.status !== null && String(data.status).trim() !== '';
    const compilerError = (
      (typeof data.compiler_error === 'string' ? data.compiler_error : '') ||
      (typeof data.compiler_message === 'string' ? data.compiler_message : '')
    ).trim();
    const stdout = typeof data.program_output === 'string' ? data.program_output.trimEnd() : '';
    const stderr = typeof data.program_error === 'string' ? data.program_error.trimEnd() : '';

    if (!hasStatusField && !compilerError && !stdout && !stderr) {
      return {
        ok: false,
        exitCode: 1,
        stdout: '',
        stderr: '',
        compilerError: 'Java sandbox omitted process exit status and output.',
        sandboxUnavailable: true,
        compiler: 'OpenJDK 21 (Wandbox)',
        timingType: 'provider_round_trip_ms',
        executionTimeMs: elapsed,
      };
    }

    const parsedCode = hasStatusField ? Number.parseInt(String(data.status), 10) : 1;
    const exitCode = Number.isNaN(parsedCode) ? 1 : parsedCode;

    return {
      ok: exitCode === 0 && !compilerError,
      exitCode,
      stdout,
      stderr,
      compilerError,
      sandboxUnavailable: false,
      compiler: 'OpenJDK 21 (Wandbox)',
      timingType: 'provider_round_trip_ms',
      executionTimeMs: elapsed,
    };
  } catch (err) {
    const elapsed = Math.max(1, Math.round(performance.now() - start));
    return {
      ok: false,
      exitCode: 1,
      stdout: '',
      stderr: '',
      compilerError: err?.name === 'TimeoutError'
        ? 'Java sandbox execution timed out (25s limit).'
        : `Sandbox unreachable: ${err?.message || 'Unknown error'}`,
      sandboxUnavailable: true,
      compiler: 'OpenJDK 21',
      executionTimeMs: elapsed,
    };
  }
}
