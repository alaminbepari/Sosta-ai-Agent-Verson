import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCrc32, createZipBytes } from './zipBuilder';
import { buildCompleteNextjsProjectFiles } from './nextjsProjectBuilder';

test('createZipBytes produces valid PKZIP archive with local headers, central directory, and EOCD', () => {
  const bytes = createZipBytes([
    { path: 'my-app/package.json', content: '{"name":"my-app"}\n' },
    { path: 'my-app/app/page.tsx', content: 'export default function Page() { return null; }\n' },
  ]);

  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Local file header signature
  assert.equal(dv.getUint32(0, true), 0x04034b50);

  // End of Central Directory signature at the tail
  const eocdOffset = bytes.byteLength - 22;
  assert.equal(dv.getUint32(eocdOffset, true), 0x06054b50);
  assert.equal(dv.getUint16(eocdOffset + 8, true), 2);
  assert.equal(dv.getUint16(eocdOffset + 10, true), 2);

  // Central directory signature at recorded offset
  const cdOffset = dv.getUint32(eocdOffset + 16, true);
  assert.equal(dv.getUint32(cdOffset, true), 0x02014b50);

  const text = new TextDecoder().decode(bytes);
  assert.ok(text.includes('my-app/package.json'));
  assert.ok(text.includes('my-app/app/page.tsx'));
  assert.equal(computeCrc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('buildCompleteNextjsProjectFiles generates a full runnable Next.js App Router scaffold', () => {
  const files = buildCompleteNextjsProjectFiles({
    projectName: 'FlowDesk Workspace',
    rawFiles: [
      {
        path: 'app/page.tsx',
        language: 'tsx',
        content: `import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import HeroBanner from '@/components/HeroBanner';

export default function HomePage() {
  const [count, setCount] = useState(0);
  return <div onClick={() => setCount(count + 1)}><Sparkles /><HeroBanner /></div>;
}
`,
      },
      {
        path: 'components/HeroBanner.tsx',
        language: 'tsx',
        content: `export default function HeroBanner() { return <section>Hello</section>; }\n`,
      },
    ],
  });

  const paths = new Set(files.map((f) => f.path));
  assert.ok(paths.has('app/page.tsx'));
  assert.ok(paths.has('app/layout.tsx'));
  assert.ok(paths.has('app/globals.css'));
  assert.ok(paths.has('components/HeroBanner.tsx'));
  assert.ok(paths.has('package.json'));
  assert.ok(paths.has('next.config.mjs'));
  assert.ok(paths.has('tsconfig.json'));
  assert.ok(paths.has('postcss.config.mjs'));
  assert.ok(paths.has('README.md'));

  const pageFile = files.find((f) => f.path === 'app/page.tsx')!;
  assert.ok(pageFile.content.startsWith("'use client';"));

  const pkg = JSON.parse(files.find((f) => f.path === 'package.json')!.content) as {
    name: string;
    scripts: Record<string, string>;
    dependencies: Record<string, string>;
  };
  assert.equal(pkg.name, 'flowdesk-workspace');
  assert.equal(pkg.scripts.dev, 'next dev');
  assert.ok(pkg.dependencies.next);
  assert.ok(pkg.dependencies['lucide-react']);
});
