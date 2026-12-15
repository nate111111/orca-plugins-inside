import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createMcpRouter, MAX_BODY_BYTES, MCP_PATH, type HttpRequest, type HttpResponse } from './router.ts'
import type { McpTool } from './tools.ts'

export const MCP_HOST = '127.0.0.1'

export interface McpServerOptions {
  port: number
  host?: string
  tools: readonly McpTool[]
  serverInfo: { name: string; version: string }
  instructions: string
  getHealth?: () => Record<string, unknown>
  log?: (message: string) => void
  retries?: number
  retryMs?: number
}

export interface McpServerHandle {
  readonly ready: Promise<number | null>
  readonly getPort: () => number | null
  readonly getError: () => string | null
  stop(): Promise<void>
}

function readBody(req: IncomingMessage): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = []
    let total = 0
    let overflow = false

    req.on('data', (chunk) => {
      if (overflow) return
      total += chunk.byteLength
      if (total > MAX_BODY_BYTES) {
        overflow = true
        chunks.length = 0
        return
      }
      chunks.push(chunk)
    })

    req.on('end', () => {
      if (overflow) {
        resolve(null)
        return
      }
      const merged = new Uint8Array(total)
      let offset = 0
      for (const c of chunks) {
        merged.set(c, offset)
        offset += c.byteLength
      }
      resolve(new TextDecoder('utf-8').decode(merged))
    })

    req.on('error', reject)
  })
}

function sendResponse(res: ServerResponse, response: HttpResponse): void {
  if (res.writableEnded) return
  res.writeHead(response.status, response.headers)
  res.end(response.body)
}

export function startMcpHttpServer(options: McpServerOptions): McpServerHandle {
  const host = options.host ?? MCP_HOST
  const log = options.log ?? (() => {})
  const route = createMcpRouter({
    tools: options.tools,
    serverInfo: options.serverInfo,
    instructions: options.instructions,
    getHealth: options.getHealth
  })

  let boundPort: number | null = null
  let lastError: string | null = null
  let stopped = false

  const activeControllers = new Set<AbortController>()

  const server = createServer((req, res) => {
    void handleRequest(req, res)
  })

  // Support long-running ask_decision / wait_decision calls without premature Node timeout resets.
  server.requestTimeout = 0
  server.headersTimeout = 60_000
  server.keepAliveTimeout = 65_000

  async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const controller = new AbortController()
    activeControllers.add(controller)

    const onClose = () => {
      if (!res.writableEnded) {
        controller.abort()
      }
    }
    res.on('close', onClose)

    try {
      const body = await readBody(req)
      if (body === null) {
        sendResponse(res, {
          status: 413,
          headers: { 'content-type': 'application/json; charset=utf-8' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            error: { code: -32600, message: 'Request body exceeds 1 MiB limit.' }
          })
        })
        return
      }

      const headers: Record<string, string | undefined> = {}
      for (const [key, value] of Object.entries(req.headers)) {
        headers[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : value
      }

      const path = (req.url ?? '/').split('?')[0] || '/'
      const httpReq: HttpRequest = {
        method: (req.method ?? 'GET').toUpperCase(),
        path,
        headers,
        body,
        signal: controller.signal
      }

      const response = await route(httpReq)
      sendResponse(res, response)
    } catch (error) {
      log(`MCP HTTP handler failed: ${error instanceof Error ? error.message : String(error)}`)
      sendResponse(res, {
        status: 500,
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32603, message: 'Internal server error.' }
        })
      })
    } finally {
      activeControllers.delete(controller)
    }
  }

  const maxRetries = options.retries ?? 10
  const retryMs = options.retryMs ?? 350
  let attempts = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let finishReady: (port: number | null) => void = () => {}

  const ready = new Promise<number | null>((resolve) => {
    let settled = false
    finishReady = (port) => {
      if (settled) return
      settled = true
      resolve(port)
    }

    server.on('error', (error) => {
      if (boundPort !== null) {
        log(`MCP server runtime error: ${error.message}`)
        return
      }
      if (error.code === 'EADDRINUSE' && attempts < maxRetries && !stopped) {
        attempts++
        retryTimer = setTimeout(() => {
          retryTimer = null
          if (stopped) {
            finishReady(null)
            return
          }
          try {
            server.close()
          } catch {
            // ignore
          }
          server.listen(options.port, host)
        }, retryMs)
        return
      }

      lastError =
        error.code === 'EADDRINUSE'
          ? `Port ${options.port} on ${host} is already in use.`
          : error.message
      log(`MCP server failed to start: ${lastError}`)
      finishReady(null)
    })

    server.on('listening', () => {
      const addr = server.address()
      const actualPort = addr && typeof addr === 'object' ? addr.port : options.port
      if (stopped) {
        server.close()
        finishReady(null)
        return
      }
      boundPort = actualPort
      lastError = null
      log(`Decision Gate MCP listening at http://${host}:${actualPort}${MCP_PATH}`)
      finishReady(actualPort)
    })

    server.unref()
    server.listen(options.port, host)
  })

  async function stop(): Promise<void> {
    stopped = true
    if (retryTimer) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
    for (const ctrl of activeControllers) {
      ctrl.abort()
    }
    activeControllers.clear()
    finishReady(null)

    const port = await ready
    if (port === null) {
      try {
        server.close()
      } catch {
        // ignore
      }
      return
    }

    boundPort = null
    await new Promise<void>((resolve) => {
      server.close(() => resolve())
      server.closeAllConnections()
    })
  }

  return {
    ready,
    getPort: () => boundPort,
    getError: () => lastError,
    stop
  }
}
