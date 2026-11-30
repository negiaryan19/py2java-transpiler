/** Detect high-confidence Java/C++ syntax pasted into a Python-only input. */
export function detectNonPythonSource(code) {
  if (typeof code !== 'string') return null;
  const src = code.trim();
  if (!src) return null;

  const javaSignals = [
    /^\s*package\s+[\w.]+\s*;/m,
    /^\s*import\s+java(?:x)?\./m,
    /\bpublic\s+(?:static\s+)?(?:class|interface|enum|record)\s+\w+/,
    /\bpublic\s+static\s+void\s+main\s*\(/,
    /\bSystem\.(?:out|err)\.(?:print|println)\s*\(/,
  ];
  const cppSignals = [
    /^\s*#\s*include\s*[<"]/m,
    /\busing\s+namespace\s+std\s*;/,
    /\bstd::(?:cout|cin|vector|string)\b/,
    /\b(?:int|auto)\s+main\s*\(/,
    /\b(?:cout|cin)\s*(?:<<|>>)/,
  ];
  const count = (patterns) => patterns.reduce((total, pattern) => total + Number(pattern.test(src)), 0);
  if (count(javaSignals) >= 2) return 'Java';
  if (count(cppSignals) >= 2) return 'C++';
  return null;
}
