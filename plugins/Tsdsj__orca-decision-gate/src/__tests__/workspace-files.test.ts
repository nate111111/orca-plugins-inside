import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import { assert, describe, test } from 'orca/testing'
import { renderMarkdown } from '../panel/markdown.ts'
import type { DecisionRecord, WorkspaceSummary } from '../protocol.ts'
import {
  appendWorkspaceAdrFile,
  MAX_PREVIEW_BYTES,
  readWorkspaceFilePreview
} from '../security/workspace-files.ts'

function sampleDecision(workspacePath: string): DecisionRecord {
  return {
    id: 'dec_test01',
    title: 'Security test decision',
    summary: 'Testing file preview boundaries',
    options: [{ id: 'A', label: 'Proceed' }],
    contextFiles: ['docs/scope-survey.md'],
    allowCustomReply: true,
    workspaceId: 'ws-1',
    workspacePath,
    status: 'pending',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
}

describe('Workspace file preview & Markdown XSS security', () => {
  test('reads workspace-contained files and blocks path traversal and outside absolute paths', async () => {
    const outerDir = await mkdtemp(path.join(os.tmpdir(), 'dg-sec-'))
    const wsDir = path.join(outerDir, 'workspace')
    const docsDir = path.join(wsDir, 'docs')
    await mkdir(docsDir, { recursive: true })

    const insideFile = path.join(docsDir, 'scope-survey.md')
    const outsideFile = path.join(outerDir, 'secret.txt')
    const binaryFile = path.join(wsDir, 'blob.bin')
    const hugeFile = path.join(wsDir, 'huge.txt')

    await writeFile(insideFile, '# Scope\n\nSafe workspace doc.\n', 'utf8')
    await writeFile(outsideFile, 'TOP SECRET OUTSIDE WORKSPACE', 'utf8')
    await writeFile(binaryFile, '\u0000\u0001\u0002PNG', 'utf8')
    await writeFile(hugeFile, 'A'.repeat(MAX_PREVIEW_BYTES + 1024), 'utf8')

    const workspaces: WorkspaceSummary[] = [
      { id: 'ws-1', name: 'demo', project: 'demo', path: wsDir, branch: 'main', hostId: 'local' }
    ]
    const decision = sampleDecision(wsDir)

    try {
      // Valid relative path
      const ok = await readWorkspaceFilePreview(decision, 'docs/scope-survey.md', workspaces)
      assert.equal(ok.language, 'markdown')
      assert.equal(ok.truncated, false)
      assert.equal(ok.canOpenInEditor, true)
      assert.ok(ok.content.includes('Safe workspace doc.'))

      // Relative traversal refused
      await assert.rejects(
        () => readWorkspaceFilePreview(decision, '../secret.txt', workspaces),
        /outside known Orca workspaces|Access denied/i
      )

      // Outside absolute path refused
      await assert.rejects(
        () => readWorkspaceFilePreview(decision, outsideFile, workspaces),
        /outside known Orca workspaces|Access denied/i
      )

      // Binary file refused for inline preview
      await assert.rejects(
        () => readWorkspaceFilePreview(decision, 'blob.bin', workspaces),
        /Binary files cannot be previewed/i
      )

      // Oversized text file is truncated safely
      const large = await readWorkspaceFilePreview(decision, 'huge.txt', workspaces)
      assert.equal(large.truncated, true)
      assert.equal(large.content.length, MAX_PREVIEW_BYTES)

      // ADR append allows workspace-relative path and refuses traversal/absolute
      const adrPath = await appendWorkspaceAdrFile(wsDir, '.orca/decisions.md', '## ADR 1\n')
      const adrContent = await readFile(adrPath, 'utf8')
      assert.equal(adrContent, '## ADR 1\n')

      await assert.rejects(
        () => appendWorkspaceAdrFile(wsDir, '../escape.md', 'nope'),
        /escapes the workspace root/i
      )
      await assert.rejects(
        () => appendWorkspaceAdrFile(wsDir, outsideFile, 'nope'),
        /must be a relative path/i
      )
    } finally {
      await rm(outerDir, { recursive: true, force: true })
    }
  })

  test('renders Markdown safely without script tags or javascript: URLs', () => {
    const dirty = [
      '# Title <script>alert(1)</script>',
      '',
      'Click [evil](javascript:alert(2)) or [safe](https://orca.dev).',
      '',
      '- [x] Checked **item** with `inline <img onerror=alert(3)>`'
    ].join('\n')

    const html = renderMarkdown(dirty)
    assert.ok(!html.includes('<script>'), 'Must escape raw script tags')
    assert.ok(!html.includes('javascript:'), 'Must strip javascript: URLs')
    assert.ok(!html.includes('<img'), 'Must escape HTML inside code spans')
    assert.ok(html.includes('data-external-url="https://orca.dev"'), 'Allows safe https links')
    assert.ok(html.includes('md-task-box is-checked'), 'Renders task checklist items')
  })
})
