// Zero-dependency, XSS-safe Markdown renderer for Orca isolated frames.
// All raw text is HTML-escaped first; links only allow http:, https:, mailto:.

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderInline(raw: string): string {
  // Split by inline code spans first so markdown symbols inside code stay untouched.
  const segments = raw.split(/(`[^`\n]+`)/g)
  return segments
    .map((segment) => {
      if (segment.startsWith('`') && segment.endsWith('`') && segment.length >= 2) {
        return `<code class="md-inline-code">${escapeHtml(segment.slice(1, -1))}</code>`
      }
      let html = escapeHtml(segment)
      // Links: [label](url)
      html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => {
        const lower = url.toLowerCase()
        if (lower.startsWith('https://') || lower.startsWith('http://') || lower.startsWith('mailto:')) {
          return `<a class="md-link" data-external-url="${url}" href="#">${label}</a>`
        }
        return `<span class="md-file-ref">${label}</span>`
      })
      // Bold **text**
      html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      // Italic *text* or _text_
      html = html.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
      html = html.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
      // Strikethrough ~~text~~
      html = html.replace(/~~([^~]+)~~/g, '<del>$1</del>')
      return html
    })
    .join('')
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed.includes('|')) return false
  const cells = trimmed.replace(/^\|/, '').replace(/\|$/, '').split('|')
  return cells.length >= 2 && cells.every((c) => /^\s*:?-{3,}:?\s*$/.test(c))
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())
}

export function renderMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i++
      continue
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = escapeHtml(trimmed.slice(3).trim())
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      if (i < lines.length) i++ // consume closing ```
      const langBadge = lang ? `<div class="md-code-lang">${lang}</div>` : ''
      out.push(
        `<div class="md-code-wrap">${langBadge}<pre class="md-code-block"><code>${escapeHtml(codeLines.join('\n'))}</code></pre></div>`
      )
      continue
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr class="md-hr" />')
      i++
      continue
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/)
    if (headingMatch) {
      const level = Math.min(6, headingMatch[1].length)
      out.push(`<h${level} class="md-h md-h${level}">${renderInline(headingMatch[2])}</h${level}>`)
      i++
      continue
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      out.push(`<blockquote class="md-quote">${renderInline(quoteLines.join(' '))}</blockquote>`)
      continue
    }

    // GFM Table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]))
        i++
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>`
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${headers.map((_, idx) => `<td>${renderInline(r[idx] ?? '')}</td>`).join('')}</tr>`)
        .join('')}</tbody>`
      out.push(`<div class="md-table-wrap"><table class="md-table">${thead}${tbody}</table></div>`)
      continue
    }

    // Unordered or task list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const content = lines[i].trim().replace(/^[-*+]\s+/, '')
        const taskMatch = content.match(/^\[( |x|X)\]\s+(.*)$/)
        if (taskMatch) {
          const checked = taskMatch[1].toLowerCase() === 'x'
          items.push(
            `<li class="md-task-item"><span class="md-task-box ${checked ? 'is-checked' : ''}">${checked ? '✓' : ''}</span><span>${renderInline(taskMatch[2])}</span></li>`
          )
        } else {
          items.push(`<li>${renderInline(content)}</li>`)
        }
        i++
      }
      out.push(`<ul class="md-list">${items.join('')}</ul>`)
      continue
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const content = lines[i].trim().replace(/^\d+\.\s+/, '')
        items.push(`<li>${renderInline(content)}</li>`)
        i++
      }
      out.push(`<ol class="md-list md-olist">${items.join('')}</ol>`)
      continue
    }

    // Paragraph (coalesce consecutive plain lines)
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim())
      i++
    }
    out.push(`<p class="md-p">${renderInline(paraLines.join(' '))}</p>`)
  }

  return out.join('\n')
}
