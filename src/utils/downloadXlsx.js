import {
  findElement,
  getCellAddress,
  getOrderOfSiblings,
  insertElementMarkupAccordingToOrderOfSiblings,
  sanitizeAttributeValue,
} from 'write-excel-file/utility'

const LINK_STYLE = { textColor: '#1d4ed8', textDecoration: { underline: true } }
const isObject = (v) => v != null && typeof v === 'object'

// Real cell hyperlinks (Insert → Link). Not the HYPERLINK() formula: Excel limits that to 255 characters and the server's
// signed S3 photo links are longer, so those links did not work. A real link can have about 2,000.
// ponytail: Excel allows 65,530 links per sheet; split the sheet if an export ever has more photos than that.
export const linksFeature = {
  files: {
    transform: {
      'xl/worksheets/sheet{id}.xml': {
        transform: (xml, { links }) =>
          links?.length && findElement(xml, 'worksheet')
            ? insertElementMarkupAccordingToOrderOfSiblings(
                xml,
                `<hyperlinks>${links.map((l, i) => `<hyperlink ref="${l.cell}" r:id="rId-link-${i + 1}"/>`).join('')}</hyperlinks>`,
                getOrderOfSiblings('xl/worksheets/sheet{id}.xml', 'worksheet'),
                'worksheet',
              )
            : xml,
      },
      'xl/worksheets/_rels/sheet{id}.xml.rels': {
        insert: ({ links }) =>
          links
            ?.map(
              (l, i) =>
                `<Relationship Id="rId-link-${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${sanitizeAttributeValue(l.url)}" TargetMode="External"/>`,
            )
            .join(''),
      },
    },
  },
}

// Our sheets → the library's sheets. Cells: a plain value, { link, text } (clickable), or { value, ...style / rowSpan / columnSpan }.
export function toExcelSheets(sheets) {
  return sheets.map(({ name, rows }) => {
    const [header, ...body] = rows
    const links = []
    const cell = (v, row, column) => {
      if (v === '' || v == null) return null
      if (!isObject(v) || !('link' in v)) return v
      const { link, text, ...style } = v
      if (!link) return Object.keys(style).length ? { value: null, ...style } : null
      links.push({ cell: getCellAddress(row, column), url: link })
      return { value: text, ...LINK_STYLE, ...style }
    }
    const data = [
      header.map((value) => ({ value, fontWeight: 'bold' })),
      ...body.map((r, i) => r.map((v, j) => cell(v, i + 1, j))),
    ]
    // Column width from its longest text; cells merged across columns don't count.
    const width = (v) => (isObject(v) ? (v.columnSpan ? 0 : String(v.text ?? v.value ?? '').length) : String(v ?? '').length) + 2
    return {
      sheet: name,
      data,
      links,
      columns: header.map((_, i) => ({ width: Math.min(40, rows.reduce((w, r) => Math.max(w, width(r[i])), 10)) })),
      stickyRowsCount: 1,
    }
  })
}

// Real Excel file. sheets: [{ name, rows }] where rows = [header, ...rows] (header shown bold).
// The library is loaded only when someone exports.
export async function downloadXlsx(filename, sheets) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  await writeExcelFile(toExcelSheets(sheets), { features: [linksFeature] }).toFile(filename)
}
