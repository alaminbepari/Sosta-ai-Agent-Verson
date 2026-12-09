import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AgentWorkspaceStore,
  executeAgentTool,
  extractFencedFilesFromMarkdown,
  runSafeFetchUrl,
  sanitizeWorkspaceFilePath,
} from './agentTools';
import { parseXmlToolCallsFromText } from './aiRouter';

test('sanitizeWorkspaceFilePath normalizes clean paths and blocks traversal or secrets', () => {
  assert.equal(sanitizeWorkspaceFilePath('./app/page.tsx'), 'app/page.tsx');
  assert.equal(sanitizeWorkspaceFilePath('/components/Nav.tsx'), 'components/Nav.tsx');
  assert.equal(sanitizeWorkspaceFilePath('../secret.txt'), null);
  assert.equal(sanitizeWorkspaceFilePath('.env.local'), null);
  assert.equal(sanitizeWorkspaceFilePath('node_modules/pkg/index.js'), null);
  assert.equal(sanitizeWorkspaceFilePath('.git/config'), null);
});

test('AgentWorkspaceStore write, read, edit, list, and delete workflow', async () => {
  const workspace = new AgentWorkspaceStore();
  const ctx = {
    workspace,
    includeWorkspaceTools: true,
    includeWebTools: true,
  };

  const w1 = await executeAgentTool(
    'write_file',
    { path: 'app/page.tsx', content: "'use client';\nexport default function Page(){ return <h1>Hello</h1>; }" },
    ctx
  );
  assert.equal(w1.ok, true);

  const l1 = await executeAgentTool('list_files', {}, ctx);
  assert.equal(l1.ok, true);
  assert.match(l1.output, /app\/page\.tsx/);

  const e1 = await executeAgentTool(
    'edit_file',
    { path: 'app/page.tsx', target: '<h1>Hello</h1>', replacement: '<h1>Updated</h1>' },
    ctx
  );
  assert.equal(e1.ok, true);

  const r1 = await executeAgentTool('read_file', { path: 'app/page.tsx' }, ctx);
  assert.equal(r1.ok, true);
  assert.match(r1.output, /<h1>Updated<\/h1>/);

  const d1 = await executeAgentTool('delete_file', { path: 'app/page.tsx' }, ctx);
  assert.equal(d1.ok, true);
  assert.equal(workspace.listFiles().length, 0);
});

test('verify_preview catches compile errors and passes after edit_file self-heal', async () => {
  const workspace = new AgentWorkspaceStore();
  const ctx = {
    workspace,
    includeWorkspaceTools: true,
    includeWebTools: false,
  };

  await executeAgentTool(
    'write_file',
    {
      path: 'app/page.tsx',
      content: "'use client';\nexport default function Broken(){ return <div><span>Broken JSX</div>; }",
    },
    ctx
  );

  const failVerify = await executeAgentTool('verify_preview', { title: 'Test App' }, ctx);
  assert.equal(failVerify.ok, false);
  assert.match(failVerify.output, /Workspace Validation Errors|Preview Compile Error/i);

  const fixEdit = await executeAgentTool(
    'edit_file',
    {
      path: 'app/page.tsx',
      target: '<span>Broken JSX</div>',
      replacement: '<span>Fixed JSX</span></div>',
    },
    ctx
  );
  assert.equal(fixEdit.ok, true);

  const passVerify = await executeAgentTool('verify_preview', { title: 'Test App' }, ctx);
  assert.equal(passVerify.ok, true);
  const parsed = JSON.parse(passVerify.output) as { ok: boolean; sessionId: string; routes: string[] };
  assert.equal(parsed.ok, true);
  assert.ok(parsed.sessionId);
  assert.ok(parsed.routes.includes('/'));
});

test('runSafeFetchUrl blocks SSRF internal, loopback, and plain HTTP targets', async () => {
  const rLocal = await runSafeFetchUrl('https://localhost:3000/api/health');
  assert.equal(rLocal.ok, false);

  const rMetadata = await runSafeFetchUrl('http://169.254.169.254/latest/meta-data/');
  assert.equal(rMetadata.ok, false);

  const rPrivate = await runSafeFetchUrl('https://192.168.1.10/admin');
  assert.equal(rPrivate.ok, false);
});

test('parseXmlToolCallsFromText extracts XML fallback tool calls and strips tags cleanly', () => {
  const raw =
    'Let me search that first.\n<tool_call>{"name":"web_search","arguments":{"query":"Next.js 16"}}</tool_call>';
  const res = parseXmlToolCallsFromText(raw);
  assert.equal(res.cleanText, 'Let me search that first.');
  assert.equal(res.toolCalls.length, 1);
  assert.equal(res.toolCalls[0].name, 'web_search');
  assert.equal(res.toolCalls[0].arguments.query, 'Next.js 16');
});

test('extractFencedFilesFromMarkdown seeds workspace from legacy path-tagged code blocks', () => {
  const md = [
    'Intro text',
    '```tsx:components/Hero.tsx\nexport function Hero(){ return <section>Hi</section>; }\n```',
    '```tsx:app/page.tsx\nimport { Hero } from "../components/Hero";\nexport default function Page(){ return <Hero />; }\n```',
  ].join('\n\n');

  const files = extractFencedFilesFromMarkdown(md);
  assert.equal(files.length, 2);
  assert.equal(files[0].path, 'components/Hero.tsx');
  assert.equal(files[1].path, 'app/page.tsx');
});

test('verify_preview catches truncated app/layout.tsx and unsupported npm imports like zustand', async () => {
  const workspace = new AgentWorkspaceStore();
  const ctx = {
    workspace,
    includeWorkspaceTools: true,
    includeWebTools: false,
  };

  await executeAgentTool(
    'write_file',
    { path: 'app/layout.tsx', content: 'export const metadata:' },
    ctx
  );
  await executeAgentTool(
    'write_file',
    { path: 'app/page.tsx', content: "'use client';\nexport default function Page(){ return <div>Hi</div>; }" },
    ctx
  );

  const layoutFail = await executeAgentTool('verify_preview', { title: 'Test' }, ctx);
  assert.equal(layoutFail.ok, false);
  assert.match(layoutFail.output, /app\/layout\.tsx/);

  await executeAgentTool(
    'write_file',
    { path: 'app/layout.tsx', content: 'export default function Layout({ children }: { children: any }) { return children; }' },
    ctx
  );
  await executeAgentTool(
    'write_file',
    { path: 'lib/store.ts', content: "import { create } from 'zustand';\nexport const useStore = () => ({});" },
    ctx
  );

  const pkgFail = await executeAgentTool('verify_preview', { title: 'Test' }, ctx);
  assert.equal(pkgFail.ok, false);
  assert.match(pkgFail.output, /zustand/);

  const typesOnlyStore = new AgentWorkspaceStore();
  await executeAgentTool(
    'write_file',
    { path: 'components/types.ts', content: 'export interface Item { id: string; }' },
    { workspace: typesOnlyStore, includeWorkspaceTools: true, includeWebTools: false }
  );
  const entryFail = await executeAgentTool(
    'verify_preview',
    { title: 'Test' },
    { workspace: typesOnlyStore, includeWorkspaceTools: true, includeWebTools: false }
  );
  assert.equal(entryFail.ok, false);
  assert.match(entryFail.output, /app\/page\.tsx/);
});

test('concurrent buildPreviewSession calls with same sessionId serialize without Windows EPERM/ENOENT', async () => {
  const { buildPreviewSession } = await import('./previewRuntime');
  const files = [
    {
      path: 'app/page.tsx',
      language: 'tsx',
      content: "'use client';\nexport default function Page(){ return <h1>Concurrent OK</h1>; }",
    },
  ];
  const results = await Promise.all([
    buildPreviewSession({ sessionId: 'app-concurrent-test', title: 'Test', kind: 'react', files }),
    buildPreviewSession({ sessionId: 'app-concurrent-test', title: 'Test', kind: 'react', files }),
    buildPreviewSession({ sessionId: 'app-concurrent-test', title: 'Test', kind: 'react', files }),
  ]);
  for (const r of results) {
    assert.equal(r.compileError, undefined);
    assert.equal(r.sessionId, 'app-concurrent-test');
  }
});
