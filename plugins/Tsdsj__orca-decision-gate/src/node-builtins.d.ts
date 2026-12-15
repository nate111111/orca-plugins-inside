// Minimal ambient typings for Node.js built-ins used by the trusted-worker and node:test suites.
// Keeps the plugin zero-dependency (no @types/node install required for `tsc -p .`).

declare module 'node:http' {
  export interface IncomingHttpHeaders {
    [header: string]: string | string[] | undefined
  }
  export interface IncomingMessage {
    method?: string
    url?: string
    headers: IncomingHttpHeaders
    destroyed?: boolean
    on(event: 'data', listener: (chunk: Uint8Array) => void): this
    on(event: 'end', listener: () => void): this
    on(event: 'close', listener: () => void): this
    on(event: 'error', listener: (err: Error) => void): this
    on(event: string, listener: (...args: unknown[]) => void): this
  }
  export interface ServerResponse {
    statusCode: number
    writableEnded?: boolean
    writeHead(statusCode: number, headers?: Record<string, string | number | readonly string[]>): this
    setHeader(name: string, value: string | number | readonly string[]): this
    write(chunk: string | Uint8Array): boolean
    end(chunk?: string | Uint8Array): this
    on(event: 'close', listener: () => void): this
  }
  export interface AddressInfo {
    address: string
    family: string
    port: number
  }
  export interface Server {
    requestTimeout: number
    headersTimeout: number
    keepAliveTimeout: number
    listen(port: number, hostname?: string, callback?: () => void): this
    close(callback?: (err?: Error) => void): this
    closeAllConnections(): void
    unref(): this
    address(): AddressInfo | string | null
    on(event: 'error', listener: (err: Error & { code?: string }) => void): this
    on(event: 'listening', listener: () => void): this
    on(event: string, listener: (...args: unknown[]) => void): this
  }
  export function createServer(listener: (req: IncomingMessage, res: ServerResponse) => void): Server
}

declare module 'node:fs/promises' {
  export interface FileStat {
    size: number
    isFile(): boolean
    isDirectory(): boolean
  }
  export function readFile(path: string, encoding: 'utf8'): Promise<string>
  export function readFile(path: string): Promise<Uint8Array>
  export function writeFile(path: string, data: string, encoding?: 'utf8'): Promise<void>
  export function appendFile(path: string, data: string, encoding?: 'utf8'): Promise<void>
  export function mkdir(path: string, options?: { recursive?: boolean }): Promise<string | undefined>
  export function stat(path: string): Promise<FileStat>
  export function realpath(path: string): Promise<string>
  export function mkdtemp(prefix: string): Promise<string>
  export function rm(path: string, options?: { recursive?: boolean; force?: boolean }): Promise<void>
}

declare module 'node:path' {
  export const sep: string
  export function resolve(...paths: string[]): string
  export function join(...paths: string[]): string
  export function relative(from: string, to: string): string
  export function dirname(path: string): string
  export function basename(path: string, suffix?: string): string
  export function extname(path: string): string
  export function isAbsolute(path: string): boolean
}

declare module 'node:crypto' {
  export function randomUUID(): string
}

declare module 'node:os' {
  export function tmpdir(): string
}
