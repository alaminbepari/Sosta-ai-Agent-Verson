export interface ArtifactProjectFile {
  path: string;
  language: string;
  content: string;
  isScaffold?: boolean;
}

const CLIENT_HOOK_OR_HANDLER_RE =
  /\b(?:useState|useEffect|useLayoutEffect|useRef|useMemo|useCallback|useReducer|useContext|useRouter|usePathname|useSearchParams|useParams|onClick|onChange|onSubmit|onKeyDown|onInput|window\.|document\.)\b/;

export function normalizeProjectFilePath(rawPath: string): string {
  return rawPath
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

export function slugifyProjectName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'sostaai-nextjs-app';
}

export function inferLanguageFromPath(filePath: string, fallback = 'tsx'): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.ts')) return 'ts';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.svg')) return 'svg';
  return fallback;
}

function ensureClientDirectiveIfNeeded(filePath: string, content: string): string {
  const lower = filePath.toLowerCase();
  if (!/\.(tsx|jsx)$/.test(lower)) return content;
  if (/(?:^|\/)layout\.(tsx|jsx)$/.test(lower)) return content;
  if (/^\s*['"]use (?:client|server)['"]/.test(content)) return content;
  if (!CLIENT_HOOK_OR_HANDLER_RE.test(content)) return content;
  return `'use client';\n\n${content}`;
}

function detectUsedPackages(files: ArtifactProjectFile[]): {
  lucide: boolean;
  framerMotion: boolean;
  recharts: boolean;
  clsx: boolean;
} {
  const combined = files.map((f) => f.content).join('\n');
  return {
    lucide: /from\s+['"]lucide-react/.test(combined),
    framerMotion: /from\s+['"](?:framer-motion|motion\/react)['"]/.test(combined),
    recharts: /from\s+['"]recharts['"]/.test(combined),
    clsx: /from\s+['"](?:clsx|tailwind-merge)['"]/.test(combined),
  };
}

function fileSortPriority(filePath: string): number {
  const p = filePath.toLowerCase();
  if (p === 'app/page.tsx' || p === 'src/app/page.tsx' || p === 'app/page.jsx') return 0;
  if (p === 'app/layout.tsx' || p === 'src/app/layout.tsx') return 1;
  if (p === 'app/globals.css' || p === 'src/app/globals.css') return 2;
  if (p.startsWith('app/') || p.startsWith('src/app/')) return 3;
  if (p.startsWith('components/') || p.startsWith('src/components/')) return 4;
  if (p.startsWith('lib/') || p.startsWith('src/lib/') || p.startsWith('data/')) return 5;
  if (p === 'package.json') return 10;
  if (p.startsWith('next.config')) return 11;
  if (p === 'tsconfig.json') return 12;
  if (p.startsWith('postcss.config') || p.startsWith('tailwind.config')) return 13;
  if (p === '.gitignore') return 14;
  if (p === 'readme.md') return 15;
  return 6;
}

/**
 * Synthesizes a complete, locally runnable Next.js App Router project from any set of
 * parsed code files without overwriting user/AI-provided files.
 */
export function buildCompleteNextjsProjectFiles(params: {
  projectName: string;
  rawFiles: ArtifactProjectFile[];
  extraCss?: string;
}): ArtifactProjectFile[] {
  const slug = slugifyProjectName(params.projectName);
  const fileMap = new Map<string, ArtifactProjectFile>();

  for (const file of params.rawFiles) {
    const cleanPath = normalizeProjectFilePath(file.path);
    if (!cleanPath) continue;
    fileMap.set(cleanPath, {
      path: cleanPath,
      language: file.language || inferLanguageFromPath(cleanPath),
      content: ensureClientDirectiveIfNeeded(cleanPath, file.content),
      isScaffold: file.isScaffold,
    });
  }

  const usesSrcDir = Array.from(fileMap.keys()).some((p) => p.startsWith('src/'));
  const appPrefix = usesSrcDir ? 'src/app' : 'app';

  // Ensure an entry page exists at app/page.tsx
  const hasAppPage =
    fileMap.has(`${appPrefix}/page.tsx`) ||
    fileMap.has(`${appPrefix}/page.jsx`) ||
    fileMap.has('app/page.tsx') ||
    fileMap.has('src/app/page.tsx');

  if (!hasAppPage) {
    const firstPageCandidate = Array.from(fileMap.values()).find((f) =>
      /\.(tsx|jsx)$/.test(f.path)
    );
    if (firstPageCandidate && /^(?:app|App|Home|index|page|Main)\.(tsx|jsx)$/i.test(firstPageCandidate.path)) {
      fileMap.delete(firstPageCandidate.path);
      const targetPath = `${appPrefix}/page.${firstPageCandidate.path.endsWith('.jsx') ? 'jsx' : 'tsx'}`;
      fileMap.set(targetPath, {
        ...firstPageCandidate,
        path: targetPath,
        content: ensureClientDirectiveIfNeeded(targetPath, firstPageCandidate.content),
      });
    } else if (firstPageCandidate) {
      const compBase = firstPageCandidate.path.replace(/\.(tsx|jsx)$/, '');
      const importPath = `@/${compBase}`;
      fileMap.set(`${appPrefix}/page.tsx`, {
        path: `${appPrefix}/page.tsx`,
        language: 'tsx',
        isScaffold: true,
        content: `'use client';\n\nimport AppEntry from '${importPath}';\n\nexport default function HomePage() {\n  return <AppEntry />;\n}\n`,
      });
    }
  }

  const hasTypeScript = Array.from(fileMap.keys()).some((p) => /\.(ts|tsx)$/.test(p));
  const globalsPath = `${appPrefix}/globals.css`;
  if (!fileMap.has(globalsPath)) {
    const customCss = (params.extraCss || '').trim();
    const cssLines = ['@import "tailwindcss";'];
    if (customCss) {
      cssLines.push('', customCss);
    } else {
      cssLines.push(
        '',
        ':root {',
        '  color-scheme: light dark;',
        '}',
        '',
        'body {',
        '  margin: 0;',
        '  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;',
        '}'
      );
    }
    fileMap.set(globalsPath, {
      path: globalsPath,
      language: 'css',
      isScaffold: true,
      content: `${cssLines.join('\n')}\n`,
    });
  }

  const layoutPath = `${appPrefix}/layout.${hasTypeScript ? 'tsx' : 'jsx'}`;
  if (!fileMap.has(layoutPath)) {
    const safeTitle = params.projectName.replace(/'/g, "\\'");
    fileMap.set(layoutPath, {
      path: layoutPath,
      language: hasTypeScript ? 'tsx' : 'jsx',
      isScaffold: true,
      content: hasTypeScript
        ? `import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '${safeTitle}',
  description: 'Built with SostaAI Next.js Artifact Canvas',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
`
        : `import './globals.css';

export const metadata = {
  title: '${safeTitle}',
  description: 'Built with SostaAI Next.js Artifact Canvas',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
`,
    });
  }

  const pkgs = detectUsedPackages(Array.from(fileMap.values()));

  if (!fileMap.has('package.json')) {
    const dependencies: Record<string, string> = {
      next: '^15.2.0',
      react: '^19.0.0',
      'react-dom': '^19.0.0',
    };
    if (pkgs.lucide) dependencies['lucide-react'] = '^0.475.0';
    if (pkgs.framerMotion) dependencies['framer-motion'] = '^12.0.0';
    if (pkgs.recharts) dependencies.recharts = '^2.15.0';
    if (pkgs.clsx) {
      dependencies.clsx = '^2.1.1';
      dependencies['tailwind-merge'] = '^3.0.2';
    }

    const devDependencies: Record<string, string> = {
      tailwindcss: '^4.0.0',
      '@tailwindcss/postcss': '^4.0.0',
    };
    if (hasTypeScript) {
      devDependencies.typescript = '^5.7.3';
      devDependencies['@types/node'] = '^22.10.0';
      devDependencies['@types/react'] = '^19.0.0';
      devDependencies['@types/react-dom'] = '^19.0.0';
    }

    fileMap.set('package.json', {
      path: 'package.json',
      language: 'json',
      isScaffold: true,
      content: `${JSON.stringify(
        {
          name: slug,
          version: '0.1.0',
          private: true,
          scripts: {
            dev: 'next dev',
            build: 'next build',
            start: 'next start',
          },
          dependencies,
          devDependencies,
        },
        null,
        2
      )}\n`,
    });
  }

  if (!fileMap.has('next.config.mjs') && !fileMap.has('next.config.ts') && !fileMap.has('next.config.js')) {
    fileMap.set('next.config.mjs', {
      path: 'next.config.mjs',
      language: 'javascript',
      isScaffold: true,
      content: `/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
`,
    });
  }

  if (!fileMap.has('postcss.config.mjs') && !fileMap.has('postcss.config.js')) {
    fileMap.set('postcss.config.mjs', {
      path: 'postcss.config.mjs',
      language: 'javascript',
      isScaffold: true,
      content: `const config = {
  plugins: {
    '@tailwindcss/postcss': {},
  },
};

export default config;
`,
    });
  }

  if (hasTypeScript && !fileMap.has('tsconfig.json')) {
    fileMap.set('tsconfig.json', {
      path: 'tsconfig.json',
      language: 'json',
      isScaffold: true,
      content: `${JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2017',
            lib: ['dom', 'dom.iterable', 'esnext'],
            allowJs: true,
            skipLibCheck: true,
            strict: true,
            noEmit: true,
            esModuleInterop: true,
            module: 'esnext',
            moduleResolution: 'bundler',
            resolveJsonModule: true,
            isolatedModules: true,
            jsx: 'preserve',
            incremental: true,
            plugins: [{ name: 'next' }],
            paths: {
              '@/*': [usesSrcDir ? './src/*' : './*'],
            },
          },
          include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
          exclude: ['node_modules'],
        },
        null,
        2
      )}\n`,
    });
  }

  if (!fileMap.has('.gitignore')) {
    fileMap.set('.gitignore', {
      path: '.gitignore',
      language: 'text',
      isScaffold: true,
      content: `node_modules\n.next\nout\n.env*.local\n`,
    });
  }

  if (!fileMap.has('README.md')) {
    fileMap.set('README.md', {
      path: 'README.md',
      language: 'markdown',
      isScaffold: true,
      content: `# ${params.projectName}

Generated with SostaAI Next.js Artifact Canvas.

## Run Locally

\`\`\`bash
npm install
npm run dev
\`\`\`

Then open http://localhost:3000 in your browser.
`,
    });
  }

  return Array.from(fileMap.values()).sort((a, b) => {
    const pa = fileSortPriority(a.path);
    const pb = fileSortPriority(b.path);
    if (pa !== pb) return pa - pb;
    return a.path.localeCompare(b.path);
  });
}
