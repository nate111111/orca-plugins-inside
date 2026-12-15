import { randomUUID } from 'node:crypto'
import type { McpTool } from './tools.ts'

export const MCP_PATH = '/mcp'
export const HEALTH_PATH = '/health'
export const MAX_BODY_BYTES = 1024 * 1024 // 1 MiB

const SUPPORTED_PROTOCOL_VERSIONS = new Set(['2025-06-18', '2025-03-26', '2024-11-05'])
const DEFAULT_PROTOCOL_VERSION = '2025-03-26'

export interface HttpRequest {
  method: string
  path: string
  headers: Record<string, string | undefined>
  body: string
  signal: AbortSignal
}

export interface HttpResponse {
  status: number
  headers: Record<string, string>
  body: string
}

export interface RouterOptions {
  tools: readonly McpTool[]
  serverInfo: { name: string; version: string }
  instructions: string
  getHealth?: () => Record<string, unknown>
}

interface JsonRpcRequest {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: unknown
}

function isAllowedHostHeader(hostHeader: string | undefined): boolean {
  if (!hostHeader) return true
  const raw = hostHeader.trim().toLowerCase()
  // Allow 127.0.0.1[:port], localhost[:port], [::1][:port]
  if (/^127\.0\.0\.1(?::\d+)?$/.test(raw)) return true
  if (/^localhost(?::\d+)?$/.test(raw)) return true
  if (/^\[::1\](?::\d+)?$/.test(raw)) return true
  return false
}

function isAllowedOriginHeader(originHeader: string | undefined): boolean {
  if (!originHeader) return true
  try {
    const parsed = new URL(originHeader)
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1' || parsed.hostname === '[::1]')
    )
  } catch {
    return false
  }
}

function jsonResponse(
  status: number,
  body: unknown,
  extraHeaders: Record<string, string> = {}
): HttpResponse {
  return {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extraHeaders
    },
    body: JSON.stringify(body)
  }
}

function jsonRpcError(id: string | number | null, code: number, message: string) {
  return {
    jsonrpc: '2.0',
    id,
    error: { code, message }
  }
}

export function createMcpRouter(options: RouterOptions): (req: HttpRequest) => Promise<HttpResponse> {
  const toolMap = new Map<string, McpTool>()
  for (const tool of options.tools) {
    toolMap.set(tool.definition.name, tool)
  }
  const sessions = new Set<string>()

  async function dispatchOne(
    message: unknown,
    signal: AbortSignal
  ): Promise<{ response: Record<string, unknown> | null; sessionId?: string }> {
    if (typeof message !== 'object' || message === null || Array.isArray(message)) {
      return { response: jsonRpcError(null, -32600, 'Invalid JSON-RPC request object.') }
    }

    const req = message as JsonRpcRequest
    const hasId = Object.prototype.hasOwnProperty.call(req, 'id') && req.id !== undefined
    const id = hasId ? (req.id ?? null) : null
    const method = typeof req.method === 'string' ? req.method : ''

    if (req.jsonrpc !== '2.0' || !method) {
      return { response: jsonRpcError(id, -32600, 'Invalid JSON-RPC 2.0 envelope.') }
    }

    // Notifications (no id): acknowledge with no JSON-RPC response body
    if (!hasId) {
      return { response: null }
    }

    const params =
      typeof req.params === 'object' && req.params !== null && !Array.isArray(req.params)
        ? (req.params as Record<string, unknown>)
        : {}

    switch (method) {
      case 'initialize': {
        const requestedVersion = typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
        const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requestedVersion)
          ? requestedVersion
          : DEFAULT_PROTOCOL_VERSION
        const sessionId = randomUUID()
        sessions.add(sessionId)
        return {
          sessionId,
          response: {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion,
              capabilities: {
                tools: { listChanged: false }
              },
              serverInfo: options.serverInfo,
              instructions: options.instructions
            }
          }
        }
      }

      case 'ping': {
        return {
          response: {
            jsonrpc: '2.0',
            id,
            result: {}
          }
        }
      }

      case 'tools/list': {
        return {
          response: {
            jsonrpc: '2.0',
            id,
            result: {
              tools: options.tools.map((t) => t.definition)
            }
          }
        }
      }

      case 'tools/call': {
        const name = typeof params.name === 'string' ? params.name : ''
        const tool = toolMap.get(name)
        if (!tool) {
          return { response: jsonRpcError(id, -32602, `Unknown tool: ${name}`) }
        }
        const toolArgs =
          typeof params.arguments === 'object' &&
          params.arguments !== null &&
          !Array.isArray(params.arguments)
            ? (params.arguments as Record<string, unknown>)
            : {}

        try {
          const outcome = await tool.handler(toolArgs, { signal })
          return {
            response: {
              jsonrpc: '2.0',
              id,
              result: {
                content: [
                  {
                    type: 'text',
                    text: JSON.stringify(outcome.payload, null, 2)
                  }
                ],
                structuredContent: outcome.payload,
                ...(outcome.isError ? { isError: true } : {})
              }
            }
          }
        } catch (error) {
          const errMessage = error instanceof Error ? error.message : String(error)
          return {
            response: {
              jsonrpc: '2.0',
              id,
              result: {
                content: [{ type: 'text', text: JSON.stringify({ error: errMessage }) }],
                structuredContent: { error: errMessage },
                isError: true
              }
            }
          }
        }
      }

      default:
        return { response: jsonRpcError(id, -32601, `Method not found: ${method}`) }
    }
  }

  return async function route(req: HttpRequest): Promise<HttpResponse> {
    if (!isAllowedHostHeader(req.headers['host'])) {
      return jsonResponse(403, { error: 'Forbidden host header: loopback only.' })
    }
    if (!isAllowedOriginHeader(req.headers['origin'])) {
      return jsonResponse(403, { error: 'Forbidden origin header: loopback only.' })
    }

    const normalizedPath = req.path.endsWith('/') && req.path.length > 1 ? req.path.slice(0, -1) : req.path

    if (normalizedPath === HEALTH_PATH && req.method === 'GET') {
      return jsonResponse(200, {
        ok: true,
        server: options.serverInfo.name,
        version: options.serverInfo.version,
        ...(options.getHealth ? options.getHealth() : {})
      })
    }

    if (normalizedPath !== MCP_PATH) {
      return jsonResponse(404, { error: `Not found: ${req.path}` })
    }

    if (req.method === 'OPTIONS') {
      return {
        status: 204,
        headers: {
          allow: 'POST, DELETE, OPTIONS',
          'mcp-protocol-version': DEFAULT_PROTOCOL_VERSION
        },
        body: ''
      }
    }

    if (req.method === 'DELETE') {
      const sid = req.headers['mcp-session-id']
      if (sid) sessions.delete(sid)
      return { status: 204, headers: {}, body: '' }
    }

    if (req.method === 'GET') {
      return {
        status: 405,
        headers: { allow: 'POST, DELETE, OPTIONS' },
        body: ''
      }
    }

    if (req.method !== 'POST') {
      return {
        status: 405,
        headers: { allow: 'POST, DELETE, OPTIONS' },
        body: ''
      }
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(req.body)
    } catch {
      return jsonResponse(400, jsonRpcError(null, -32700, 'Parse error: invalid JSON body.'))
    }

    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        return jsonResponse(400, jsonRpcError(null, -32600, 'Empty JSON-RPC batch is invalid.'))
      }
      const results = await Promise.all(parsed.map((item) => dispatchOne(item, req.signal)))
      const responses = results.map((r) => r.response).filter((r): r is Record<string, unknown> => r !== null)
      const createdSession = results.find((r) => r.sessionId)?.sessionId
      const extraHeaders: Record<string, string> = {}
      if (createdSession) extraHeaders['mcp-session-id'] = createdSession
      if (responses.length === 0) {
        return { status: 202, headers: extraHeaders, body: '' }
      }
      return jsonResponse(200, responses, extraHeaders)
    }

    const { response, sessionId } = await dispatchOne(parsed, req.signal)
    const extraHeaders: Record<string, string> = {}
    if (sessionId) extraHeaders['mcp-session-id'] = sessionId
    if (!response) {
      return { status: 202, headers: extraHeaders, body: '' }
    }
    return jsonResponse(200, response, extraHeaders)
  }
}
