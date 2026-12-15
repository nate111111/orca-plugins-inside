import { appendFile, mkdir, readFile, realpath, stat } from 'node:fs/promises'
import * as path from 'node:path'
import type { DecisionRecord, FilePreviewResult, WorkspaceSummary } from '../protocol.ts'

export const MAX_PREVIEW_BYTES = 256 * 1024 // 256 KiB

function isLocalWorkspace(ws: WorkspaceSummary): boolean {
  if (ws.hostId !== null && ws.hostId !== 'local') return false
  const lower = ws.path.toLowerCase()
  if (lower.startsWith('\\\\wsl.localhost\\') || lower.startsWith('\\\\wsl$\\') || lower.startsWith('//wsl.localhost/')) {
    return false
  }
  return ws.path.trim().length > 0
}

function isPathInsideRoot(realTarget: string, realRoot: string): boolean {
  const rel = path.relative(realRoot, realTarget)
  if (rel === '') return true
  return !rel.startsWith('..') && !path.isAbsolute(rel)
}

function detectLanguage(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase()
  switch (ext) {
    case '.md':
    case '.markdown':
    case '.mdx':
      return 'markdown'
    case '.ts':
    case '.tsx':
    case '.mts':
      return 'typescript'
    case '.js':
    case '.jsx':
    case '.mjs':
    case '.cjs':
      return 'javascript'
    case '.json':
      return 'json'
    case '.yaml':
    case '.yml':
      return 'yaml'
    case '.toml':
      return 'toml'
    case '.css':
      return 'css'
    case '.html':
      return 'html'
    case '.sh':
    case '.zsh':
    case '.bash':
      return 'shell'
    case '.py':
      return 'python'
    case '.go':
      return 'go'
    case '.rs':
      return 'rust'
    case '.sql':
      return 'sql'
    default:
      return 'text'
  }
}

function looksBinary(bytes: Uint8Array): boolean {
  const sampleLength = Math.min(bytes.length, 4096)
  for (let i = 0; i < sampleLength; i++) {
    if (bytes[i] === 0) return true
  }
  return false
}

export interface SafeFileMatch {
  realPath: string
  workspace: WorkspaceSummary
  relativePath: string
}

/**
 * Resolves a requested file path strictly within Orca's known local workspace directories.
 * Rejects path traversal (`..`), symlink escapes, and files outside approved workspace roots.
 */
export async function resolveWorkspaceFile(
  requestedPath: string,
  workspaces: readonly WorkspaceSummary[],
  preferredWorkspacePath?: string
): Promise<SafeFileMatch> {
  const trimmed = requestedPath.trim()
  if (!trimmed) {
    throw new Error('File path is empty.')
  }
  if (trimmed.includes('\0')) {
    throw new Error('Invalid file path.')
  }

  const localWorkspaces = workspaces.filter(isLocalWorkspace)
  if (localWorkspaces.length === 0) {
    throw new Error('No local Orca workspaces are available to read files from.')
  }

  // Resolve canonical workspace roots
  const resolvedRoots: { ws: WorkspaceSummary; realRoot: string }[] = []
  for (const ws of localWorkspaces) {
    try {
      const realRoot = await realpath(ws.path)
      resolvedRoots.push({ ws, realRoot })
    } catch {
      // Skip inaccessible workspace directories
    }
  }
  if (resolvedRoots.length === 0) {
    throw new Error('No accessible local Orca workspace roots found.')
  }

  // Order preferred workspace first
  if (preferredWorkspacePath) {
    let preferredReal: string | null = null
    try {
      preferredReal = await realpath(preferredWorkspacePath)
    } catch {
      preferredReal = null
    }
    if (preferredReal) {
      resolvedRoots.sort((a, b) => {
        if (a.realRoot === preferredReal && b.realRoot !== preferredReal) return -1
        if (b.realRoot === preferredReal && a.realRoot !== preferredReal) return 1
        return 0
      })
    }
  }

  const candidates: string[] = []
  if (path.isAbsolute(trimmed)) {
    candidates.push(path.resolve(trimmed))
  } else {
    for (const { realRoot } of resolvedRoots) {
      candidates.push(path.resolve(realRoot, trimmed))
    }
  }

  let sawExistingOutside = false
  for (const candidate of candidates) {
    let realTarget: string
    try {
      realTarget = await realpath(candidate)
    } catch {
      continue
    }

    const owner = resolvedRoots.find(({ realRoot }) => isPathInsideRoot(realTarget, realRoot))
    if (!owner) {
      sawExistingOutside = true
      continue
    }

    return {
      realPath: realTarget,
      workspace: owner.ws,
      relativePath: path.relative(owner.realRoot, realTarget)
    }
  }

  if (sawExistingOutside) {
    throw new Error('Access denied: file resolves outside known Orca workspaces.')
  }
  throw new Error(`File not found inside known workspaces: ${trimmed}`)
}

export async function readWorkspaceFilePreview(
  decision: DecisionRecord,
  requestedPath: string,
  workspaces: readonly WorkspaceSummary[]
): Promise<FilePreviewResult> {
  const match = await resolveWorkspaceFile(requestedPath, workspaces, decision.workspacePath)
  const info = await stat(match.realPath)
  if (!info.isFile()) {
    throw new Error(`Target is not a regular file: ${requestedPath}`)
  }

  const rawBytes = await readFile(match.realPath)
  if (looksBinary(rawBytes)) {
    throw new Error('Binary files cannot be previewed inline; open in editor instead.')
  }

  const truncated = rawBytes.byteLength > MAX_PREVIEW_BYTES
  const slice = truncated ? rawBytes.subarray(0, MAX_PREVIEW_BYTES) : rawBytes
  const content = new TextDecoder('utf-8', { fatal: false }).decode(slice)

  return {
    path: match.realPath,
    displayPath: match.relativePath || path.basename(match.realPath),
    content,
    truncated,
    lineCount: content.split('\n').length,
    language: detectLanguage(match.realPath),
    canOpenInEditor: true,
    workspaceId: match.workspace.id
  }
}

/**
 * Safely appends ADR Markdown to a workspace-relative path, guaranteeing the target
 * cannot traverse or symlink outside the workspace root.
 */
export async function appendWorkspaceAdrFile(
  workspacePath: string,
  relativeTarget: string,
  markdownChunk: string
): Promise<string> {
  const cleaned = relativeTarget.trim().replace(/^[/\\]+/, '')
  if (!cleaned || cleaned.includes('\0') || path.isAbsolute(relativeTarget.trim())) {
    throw new Error('ADR path must be a relative path inside the workspace (e.g. .orca/decisions.md).')
  }

  const realRoot = await realpath(workspacePath)
  const targetPath = path.resolve(realRoot, cleaned)
  if (!isPathInsideRoot(targetPath, realRoot)) {
    throw new Error('ADR path escapes the workspace root.')
  }

  const parentDir = path.dirname(targetPath)
  await mkdir(parentDir, { recursive: true })
  const realParent = await realpath(parentDir)
  if (!isPathInsideRoot(realParent, realRoot)) {
    throw new Error('ADR target directory resolves outside the workspace root.')
  }

  // If file already exists, verify its realpath is still inside root (blocks symlink writes)
  try {
    const existingReal = await realpath(targetPath)
    if (!isPathInsideRoot(existingReal, realRoot)) {
      throw new Error('ADR target file symlink resolves outside the workspace root.')
    }
  } catch (error) {
    const err = error as Error & { code?: string }
    if (err.code !== 'ENOENT') throw error
  }

  const finalPath = path.join(realParent, path.basename(targetPath))
  await appendFile(finalPath, markdownChunk, 'utf8')
  return finalPath
}
