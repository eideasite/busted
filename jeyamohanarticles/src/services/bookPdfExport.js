import { escapeHtml, isSafeRichTextUrl, richTextToHtml } from '../utils/richText.js'

const A5_WIDTH = 419.53
const A5_HEIGHT = 595.28
const CONTENT_MARGIN_X = 25
const CONTENT_MARGIN_TOP = 38
const CONTENT_MARGIN_BOTTOM = 38

const EXPORT_STYLES = `
  * { box-sizing: border-box; }
  body { margin: 0; color: #20252b; font-family: Georgia, "Noto Serif Tamil", "Latha", serif; font-size: 11pt; line-height: 1.65; }
  .book-export-document { width: 120mm; margin: 0 auto; overflow-wrap: anywhere; }
  .book-export-document h1 { margin: 0 0 8mm; font-size: 21pt; line-height: 1.25; }
  .book-export-document h2 { margin: 7mm 0 3mm; font-size: 15pt; line-height: 1.3; }
  .book-export-document h3 { margin: 5mm 0 2mm; font-size: 12pt; }
  .book-export-document p { margin: 0 0 4mm; }
  .book-export-document ul, .book-export-document ol { padding-left: 7mm; }
  .book-export-document li { margin-bottom: 2mm; }
  .book-export-document blockquote { margin: 5mm 0; padding: 2mm 4mm; border-left: 1mm solid #aeb8bf; color: #48525c; }
  .book-export-document pre { white-space: pre-wrap; overflow-wrap: anywhere; }
  .book-export-document img { display: block; max-width: 100%; max-height: 150mm; object-fit: contain; margin: 4mm auto; }
  .book-export-document a { color: #315d78; text-decoration: underline; }
  .book-cover { width: 148mm; min-height: 210mm; padding: 24mm 18mm; display: flex; flex-direction: column; justify-content: center; text-align: center; }
  .book-cover h1 { font-size: 30pt; }
  .book-cover-author { margin-top: 12mm; font-size: 14pt; }
  .book-cover-date { margin-top: 8mm; color: #66717b; font-size: 10pt; }
  .book-toc h1 { margin-bottom: 8mm; }
  .book-toc-list { list-style: none; padding: 0 !important; }
  .book-toc-row { display: flex; gap: 5mm; align-items: baseline; padding: 2.5mm 0; border-bottom: 0.25mm solid #d5d9dc; break-inside: avoid; }
  .book-toc-title { flex: 1; }
  .book-toc-page { min-width: 13mm; text-align: right; white-space: nowrap; }
  .book-content-title { margin-bottom: 7mm !important; }
`

function getPdfLibraries() {
  return Promise.all([
    import('html2pdf.js'),
    import('pdf-lib'),
  ]).then(([html2pdfModule, pdfLib]) => ({
    html2pdf: html2pdfModule.default || html2pdfModule,
    ...pdfLib,
  }))
}

function createDocumentHtml(content, className = '') {
  return `<style>${EXPORT_STYLES}</style><main class="book-export-document ${className}">${content}</main>`
}

function createCoverHtml(title, author) {
  const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date())
  return createDocumentHtml(
    `<section class="book-cover"><h1>${escapeHtml(title)}</h1><p class="book-cover-author">${escapeHtml(author || 'Author')}</p><p class="book-cover-date">${escapeHtml(date)}</p></section>`,
    'book-cover',
  )
}

function createContentsHtml(items, pageNumbers = []) {
  const rows = items.map((item, index) => (
    `<li class="book-toc-row"><span class="book-toc-title">${escapeHtml(item.title)}</span><span class="book-toc-page">${pageNumbers[index] ?? '0000'}</span></li>`
  )).join('')
  return createDocumentHtml(`<h1>Contents</h1><ol class="book-toc-list">${rows}</ol>`, 'book-toc')
}

function createItemHtml(item) {
  const title = escapeHtml(item.title || 'Untitled')
  if (item.kind === 'article') {
    const body = richTextToHtml(item.body || '').replace(/loading="lazy"/g, 'loading="eager"')
    return createDocumentHtml(`<h1 class="book-content-title">${title}</h1><article>${body || '<p></p>'}</article>`)
  }
  if (item.kind === 'post') {
    const body = richTextToHtml(item.text || '').replace(/loading="lazy"/g, 'loading="eager"')
    const image = item.image?.src
    if (image && !isSafeRichTextUrl(image, true)) {
      throw new Error(`The image for “${item.title}” is not a supported local image.`)
    }
    const imageHtml = image
      ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(item.image.name || item.title)}" loading="eager">`
      : ''
    return createDocumentHtml(`<h1 class="book-content-title">${title}</h1><article>${imageHtml}${body || '<p></p>'}</article>`)
  }
  throw new Error(`Unsupported book content type: ${item.kind}.`)
}

function waitForImages(root, itemTitle) {
  const images = [...root.querySelectorAll('img')].filter((image) => image.getAttribute('src'))
  return Promise.all(images.map((image) => new Promise((resolve, reject) => {
    image.loading = 'eager'
    const timeout = window.setTimeout(() => {
      reject(new Error(`An image timed out while preparing “${itemTitle}”.`))
    }, 15_000)
    const finish = () => {
      window.clearTimeout(timeout)
      if (image.naturalWidth > 0) resolve()
      else reject(new Error(`Could not load an image while preparing “${itemTitle}”.`))
    }
    if (image.complete) {
      finish()
      return
    }
    image.addEventListener('load', finish, { once: true })
    image.addEventListener('error', () => {
      window.clearTimeout(timeout)
      reject(new Error(`Could not load an image while preparing “${itemTitle}”.`))
    }, { once: true })
  })))
}

async function renderHtmlPdf(html2pdf, html, { cover = false, itemTitle = 'book content' } = {}) {
  const root = document.createElement('div')
  root.style.cssText = `position:fixed;left:-10000px;top:0;width:${cover ? '148mm' : '120mm'};background:#fff;`
  root.innerHTML = html
  document.body.append(root)
  try {
    await waitForImages(root, itemTitle)
    const worker = html2pdf().set({
      margin: cover ? 0 : [16, 14, 16, 14],
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false },
      jsPDF: { unit: 'mm', format: 'a5', orientation: 'portrait', compress: true },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['h1', 'h2', 'h3', 'li', 'blockquote', 'img'] },
    }).from(root).toPdf()
    const pdf = await worker.get('pdf')
    return pdf.output('arraybuffer')
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown PDF rendering error.'
    throw new Error(`Could not prepare ${itemTitle}: ${message}`, { cause: error })
  } finally {
    root.remove()
  }
}

async function loadPdfPageCount(PDFDocument, bytes, title) {
  try {
    const document = await PDFDocument.load(bytes)
    return document.getPageCount()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The file could not be opened.'
    throw new Error(`Could not read PDF “${title}”: ${message}`, { cause: error })
  }
}

function dataUrlToBytes(dataUrl) {
  const encoded = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const binary = atob(encoded)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

async function embedCanvasText(pdfDocument, text, { align = 'left' } = {}) {
  if (!text) return null
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 72
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The browser could not prepare the book header/footer.')
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#4b5563'
  context.font = '32px "Noto Serif Tamil", "Latha", Georgia, serif'
  context.textBaseline = 'middle'
  context.textAlign = align
  context.fillText(text, align === 'right' ? canvas.width : 0, canvas.height / 2, canvas.width)
  return pdfDocument.embedPng(dataUrlToBytes(canvas.toDataURL('image/png')))
}

function addRunningMatter(page, { headerImage, authorImage, pageNumber, font, rgb }) {
  const { width, height } = page.getSize()
  if (headerImage) {
    page.drawImage(headerImage, { x: 34, y: height - 27, width: width - 68, height: 15 })
  }
  if (authorImage) {
    page.drawImage(authorImage, { x: 34, y: 10, width: width - 104, height: 15 })
  }
  page.drawText(String(pageNumber), {
    x: width - 53,
    y: 12,
    size: 9,
    font,
    color: rgb(0.29, 0.33, 0.38),
  })
}

function safeFilename(title) {
  const clean = title.normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '')
  return `${clean || 'book'}.pdf`
}

export async function inspectPdfFile(file) {
  const { PDFDocument } = await import('pdf-lib')
  const bytes = await file.arrayBuffer()
  return loadPdfPageCount(PDFDocument, bytes, file.name)
}

export async function createBookPdf({ title, author, items, includeContents = true, onProgress = () => {} }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Select at least one article, post, or PDF before creating a book.')
  }
  const cleanTitle = typeof title === 'string' ? title.trim() : ''
  if (!cleanTitle) throw new Error('Enter a title for this book.')

  const { html2pdf, PDFDocument, StandardFonts, rgb } = await getPdfLibraries()
  const sections = []
  onProgress({ stage: 'cover', current: 0, total: items.length })
  const coverBytes = await renderHtmlPdf(html2pdf, createCoverHtml(cleanTitle, author), { cover: true, itemTitle: 'the cover' })

  for (const [index, item] of items.entries()) {
    onProgress({ stage: 'content', current: index + 1, total: items.length, title: item.title })
    if (item.kind === 'pdf') {
      const bytes = await item.file.arrayBuffer()
      const pageCount = await loadPdfPageCount(PDFDocument, bytes, item.title)
      sections.push({ item, bytes, pageCount, importedPdf: true })
    } else {
      const bytes = await renderHtmlPdf(html2pdf, createItemHtml(item), { itemTitle: item.title })
      const pageCount = await loadPdfPageCount(PDFDocument, bytes, item.title)
      sections.push({ item, bytes, pageCount, importedPdf: false })
    }
  }

  let contentsBytes = null
  if (includeContents) {
    onProgress({ stage: 'contents', current: items.length, total: items.length })
    const contentsItems = sections.map(({ item }) => item)
    contentsBytes = await renderHtmlPdf(html2pdf, createContentsHtml(contentsItems), { itemTitle: 'the contents page' })
    const contentsPageCount = await loadPdfPageCount(PDFDocument, contentsBytes, 'the generated contents')
    let pageNumber = 1 + contentsPageCount
    const pageNumbers = sections.map((section) => {
      const sectionStartPage = pageNumber
      pageNumber += section.pageCount
      return sectionStartPage
    })
    const finalizedContentsBytes = await renderHtmlPdf(
      html2pdf,
      createContentsHtml(contentsItems, pageNumbers),
      { itemTitle: 'the generated contents' },
    )
    const finalContentsPageCount = await loadPdfPageCount(PDFDocument, finalizedContentsBytes, 'the generated contents')
    if (finalContentsPageCount !== contentsPageCount) {
      let adjustedPageNumber = 1 + finalContentsPageCount
      const adjustedPageNumbers = sections.map((section) => {
        const sectionStartPage = adjustedPageNumber
        adjustedPageNumber += section.pageCount
        return sectionStartPage
      })
      const adjustedContentsBytes = await renderHtmlPdf(
        html2pdf,
        createContentsHtml(contentsItems, adjustedPageNumbers),
        { itemTitle: 'the generated contents' },
      )
      const adjustedContentsPageCount = await loadPdfPageCount(PDFDocument, adjustedContentsBytes, 'the generated contents')
      if (adjustedContentsPageCount !== finalContentsPageCount) {
        throw new Error('Could not keep the contents page numbers aligned with the final page layout.')
      }
      contentsBytes = adjustedContentsBytes
    } else {
      contentsBytes = finalizedContentsBytes
    }
  }

  const output = await PDFDocument.create()
  output.setTitle(cleanTitle)
  output.setAuthor(typeof author === 'string' ? author.trim() : '')
  output.setSubject('Book compiled from selected writing and PDF files')
  const headerImage = await embedCanvasText(output, cleanTitle)
  const authorImage = await embedCanvasText(output, typeof author === 'string' ? author.trim() : '')
  const pageNumberFont = await output.embedFont(StandardFonts.Helvetica)

  async function addRenderedPages(bytes) {
    const embeddedPages = await output.embedPdf(bytes)
    for (const embeddedPage of embeddedPages) {
      const page = output.addPage([A5_WIDTH, A5_HEIGHT])
      page.drawPage(embeddedPage, { x: 0, y: 0, width: A5_WIDTH, height: A5_HEIGHT })
    }
  }

  await addRenderedPages(coverBytes)
  if (contentsBytes) await addRenderedPages(contentsBytes)
  for (const { item, bytes, importedPdf } of sections) {
    if (!importedPdf) {
      await addRenderedPages(bytes)
      continue
    }
    let embeddedPages
    try {
      embeddedPages = await output.embedPdf(bytes)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The pages could not be embedded.'
      throw new Error(`Could not add PDF “${item.title}” to the book: ${message}`, { cause: error })
    }
    for (const embeddedPage of embeddedPages) {
      const page = output.addPage([A5_WIDTH, A5_HEIGHT])
      const scale = Math.min(
        (A5_WIDTH - CONTENT_MARGIN_X * 2) / embeddedPage.width,
        (A5_HEIGHT - CONTENT_MARGIN_TOP - CONTENT_MARGIN_BOTTOM) / embeddedPage.height,
      )
      const width = embeddedPage.width * scale
      const height = embeddedPage.height * scale
      page.drawPage(embeddedPage, {
        x: (A5_WIDTH - width) / 2,
        y: CONTENT_MARGIN_BOTTOM + (A5_HEIGHT - CONTENT_MARGIN_TOP - CONTENT_MARGIN_BOTTOM - height) / 2,
        width,
        height,
      })
    }
  }

  const pages = output.getPages()
  let displayedPage = 0
  for (const page of pages) {
    if (displayedPage > 0) {
      addRunningMatter(page, { headerImage, authorImage, pageNumber: displayedPage, font: pageNumberFont, rgb })
    }
    displayedPage += 1
  }
  onProgress({ stage: 'saving', current: items.length, total: items.length })
  const bytes = await output.save()
  return { bytes, filename: safeFilename(cleanTitle), pageCount: output.getPageCount() }
}
