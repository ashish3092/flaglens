/**
 * Multi-language Flagsmith SDK call-site scanner.
 * Pure TypeScript (zero vscode dependency) so it is directly unit-testable with `node:test`.
 */

export interface FlagOccurrence {
  flagName: string;
  method: string;
  line: number; // 0-indexed
  startChar: number;
  endChar: number;
}

interface PatternSpec {
  regex: RegExp;
  method: string;
  isArray?: boolean;
}

const SINGLE_FLAG_PATTERNS: PatternSpec[] = [
  // JS / TS / React / Node / Flutter SDK
  { regex: /\bhasFeature\s*\(\s*(['"`])([a-zA-Z0-9_.-]+)\1/g, method: 'hasFeature' },
  { regex: /\bgetValue\s*\(\s*(['"`])([a-zA-Z0-9_.-]+)\1/g, method: 'getValue' },
  { regex: /\bgetExperimentFlag\s*\(\s*(['"`])([a-zA-Z0-9_.-]+)\1/g, method: 'getExperimentFlag' },
  // Node / Java / Go / Python Server SDKs
  { regex: /\bisFeatureEnabled\s*\(\s*(['"`])([a-zA-Z0-9_.-]+)\1/g, method: 'isFeatureEnabled' },
  { regex: /\bgetFeatureValue\s*\(\s*(['"`])([a-zA-Z0-9_.-]+)\1/g, method: 'getFeatureValue' },
  { regex: /\bis_feature_enabled\s*\(\s*(['"])([a-zA-Z0-9_.-]+)\1/g, method: 'is_feature_enabled' },
  { regex: /\bget_feature_value\s*\(\s*(['"])([a-zA-Z0-9_.-]+)\1/g, method: 'get_feature_value' },
  { regex: /\bIsFeatureEnabled\s*\(\s*(")([a-zA-Z0-9_.-]+)"/g, method: 'IsFeatureEnabled' },
  { regex: /\bGetFeatureValue\s*\(\s*(")([a-zA-Z0-9_.-]+)"/g, method: 'GetFeatureValue' },
];

// React SDK: useFlags(['flag_a', 'flag_b'])
const USE_FLAGS_REGEX = /\buseFlags\s*\(\s*\[([^\]]+)\]/g;
const STRING_LITERAL_REGEX = /(['"`])([a-zA-Z0-9_.-]+)\1/g;

export function findFlagOccurrences(sourceText: string): FlagOccurrence[] {
  const occurrences: FlagOccurrence[] = [];
  const lines = sourceText.split(/\r?\n/);

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const lineText = lines[lineIdx];

    // Skip single-line comments to avoid noisy diagnostics
    const trimmed = lineText.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('*')) {
      continue;
    }

    for (const spec of SINGLE_FLAG_PATTERNS) {
      spec.regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = spec.regex.exec(lineText)) !== null) {
        const flagName = match[2];
        const flagOffset = match[0].indexOf(flagName);
        const startChar = match.index + flagOffset;
        occurrences.push({
          flagName,
          method: spec.method,
          line: lineIdx,
          startChar,
          endChar: startChar + flagName.length,
        });
      }
    }

    USE_FLAGS_REGEX.lastIndex = 0;
    let arrayMatch: RegExpExecArray | null;
    while ((arrayMatch = USE_FLAGS_REGEX.exec(lineText)) !== null) {
      const inner = arrayMatch[1];
      const innerStart = arrayMatch.index + arrayMatch[0].indexOf(inner);
      STRING_LITERAL_REGEX.lastIndex = 0;
      let strMatch: RegExpExecArray | null;
      while ((strMatch = STRING_LITERAL_REGEX.exec(inner)) !== null) {
        const flagName = strMatch[2];
        const startChar = innerStart + strMatch.index + 1;
        occurrences.push({
          flagName,
          method: 'useFlags',
          line: lineIdx,
          startChar,
          endChar: startChar + flagName.length,
        });
      }
    }
  }

  return occurrences;
}
