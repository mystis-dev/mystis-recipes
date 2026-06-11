import fs from 'fs';
import path from 'path';

type CompileOptions = {
  /** e.g. /repo/savoury/_src */
  srcDir: string;
  /** e.g. /repo/savoury */
  outDir: string;
};

const repoRoot = path.resolve(__dirname, '..');

// Capture everything up to "-->" so paths can contain spaces.
const INCLUDE_RE = /<!--\s*@include:\s*([\s\S]*?)\s*-->/g;

function readText(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8');
}

function stripTrailingWhitespaceLines(s: string): string {
  return s.replace(/[ \t]+\n/g, '\n');
}

function resolveIncludePath(includeFromFile: string, includePath: string): string {
  if (includePath.startsWith('/')) {
    return path.resolve(repoRoot, '.' + includePath);
  }
  // Treat as repo-root-relative by default to keep includes stable.
  return path.resolve(repoRoot, includePath);
}

function expandIncludes(content: string, fromFile: string, stack: string[] = []): string {
  return content.replace(INCLUDE_RE, (_m, includePathRaw: string) => {
    const includePath = includePathRaw.trim();
    const resolved = resolveIncludePath(fromFile, includePath);

    if (!fs.existsSync(resolved)) {
      throw new Error(`Include not found: "${includePath}" (resolved to "${resolved}") referenced from "${fromFile}"`);
    }

    const real = fs.realpathSync(resolved);
    if (stack.includes(real)) {
      const cycle = [...stack, real].map(p => path.relative(repoRoot, p)).join(' -> ');
      throw new Error(`Include cycle detected: ${cycle}`);
    }

    const raw = readText(real);
    const expanded = expandIncludes(raw, real, [...stack, real]);
    return `\n${expanded.trim()}\n`;
  });
}

function compileFile(srcFile: string, outFile: string) {
  const raw = readText(srcFile);
  const compiled = stripTrailingWhitespaceLines(expandIncludes(raw, srcFile)).trimEnd() + '\n';
  fs.writeFileSync(outFile, compiled, 'utf8');
}

function ensureDir(p: string) {
  fs.mkdirSync(p, { recursive: true });
}

function compileDir(opts: CompileOptions) {
  if (!fs.existsSync(opts.srcDir)) return;
  ensureDir(opts.outDir);

  const files = fs.readdirSync(opts.srcDir).filter(f => f.endsWith('.md'));
  for (const file of files) {
    const srcFile = path.join(opts.srcDir, file);
    const outFile = path.join(opts.outDir, file);
    compileFile(srcFile, outFile);
    console.log(`compiled: ${path.relative(repoRoot, outFile)}`);
  }
}

compileDir({
  srcDir: path.join(repoRoot, 'savoury', '_src'),
  outDir: path.join(repoRoot, 'savoury'),
});

