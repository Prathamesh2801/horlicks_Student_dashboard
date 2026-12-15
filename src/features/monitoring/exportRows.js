import { AUDIT, CLASS_CATEGORIES, photoCategoryLabel, REVIEW } from '../../constants/visit'

// Excel / CSV rows ([header, ...rows]) for the Reports page.

// Column: [header, value, adminOnly]. client = Client / Auditor: no Ground Team, POC, review or AI details, and nothing that
// says which visits or photos were approved.
const VISIT_COLUMNS = [
  ['Visit ID', (v) => v.id],
  ['Date', (v) => v.date],
  ['School', (v) => v.schoolName],
  ['District', (v) => v.cityName],
  ['Village', (v) => v.village],
  ['UDISE code', (v) => v.udise],
  ['School type', (v) => v.schoolType],
  ['Class category', (v) => v.classCategory],
  ['Ground Team', (v) => v.staffName, true],
  ['POC name', (v) => v.pocName, true],
  ['POC contact', (v) => v.pocContact, true],
  ['Review', (v) => REVIEW[v.review]?.label, true],
  ['Audit', (v) => AUDIT[v.audit?.status ?? 'none'].label],
  ['Audit remark', (v) => v.audit?.remark],
  ['Audited by', (v) => v.audit?.by, true],
  ['Audited at', (v) => v.audit?.at],
  ['Photos', (v, client) => (client ? v.photos.filter((p) => p.show).length : v.photoCount)],
  ['Unique students', (v) => v.headcount],
  ['Count corrected by Admin', (v) => (v.headcountManual ? 'Yes' : ''), true],
  ['Student count', (v) => v.studentCount],
  ['Collateral count', (v) => v.collateralCount],
  ['Faces (incl. repeats)', (v) => v.facesSeen, true],
  ['AI photos failed', (v) => v.aiFailed, true],
  ['Latitude', (v) => v.lat],
  ['Longitude', (v) => v.lng],
  ['Uploaded', (v) => v.submittedAt, true],
]

// Full link (Excel needs absolute URLs; photos through the proxy are relative).
const absolute = (url) => (url ? new URL(url, window.location.href).href : '')

const PHOTO_TYPE = { headcount: 'Headcount (AI)', common: 'School (shared)' }
const ownGps = (p) => p.lat != null // the photo's own GPS, else the visit's
const PHOTO_COLUMNS = [
  ['Photo', (p) => PHOTO_TYPE[p.type] ?? 'Normal'],
  ['Photo category', (p) => photoCategoryLabel(p.category)],
  ['Shown to client', (p) => (p.show ? 'Yes' : 'No'), true],
  ['★ Best', (p) => (p.best ? 'Yes' : '')],
  ['Photo link', (p) => ({ link: absolute(p.url), text: 'Open photo' })],
  ['Photo latitude', (p, v) => (ownGps(p) ? p.lat : v.lat)],
  ['Photo longitude', (p, v) => (ownGps(p) ? p.lng : v.lng)],
  ['Accuracy (m)', (p) => (ownGps(p) ? p.accuracy : null)],
  ['Taken at', (p) => p.takenAt],
  ['GPS from', (p) => (ownGps(p) ? 'Photo' : 'Visit')],
]
const columnsFor = (columns, client) => columns.filter(([, , adminOnly]) => !client || !adminOnly)
const headers = (columns) => columns.map(([name]) => name)

// School photos (v1.30) are shared by the school, so they repeat on each of its visits. Clients get only the shown photos.
const photosOf = (v, client) => [...v.photos, ...(v.commonPhotos ?? [])].filter((p) => !client || p.show)

// Visits by class category: 1–3, 4–6, 7–9 (always), then the ones without a class (only if there are any).
const byClass = (visits) => {
  const labels = CLASS_CATEGORIES.map((c) => c.label)
  const none = visits.filter((v) => !labels.includes(v.classCategory))
  return [
    ...labels.map((c) => ({ title: `Class ${c}`, visits: visits.filter((v) => v.classCategory === c) })),
    ...(none.length ? [{ title: 'No class category', visits: none }] : []),
  ]
}

// CSV: one plain row per visit, in class order.
export const visitRows = (visits, client = false) => {
  const columns = columnsFor(VISIT_COLUMNS, client)
  return [headers(columns), ...byClass(visits).flatMap((g) => g.visits.map((v) => columns.map(([, value]) => value(v, client))))]
}

// Excel: one sheet per class category. A totals row, then each visit's details once (merged down) with its photos beside it,
// one photo per row.
// ponytail: S3 links from the server are temporary signed URLs (S3_URL_EXPIRY), so links in an old export stop working.
export function visitSheets(visits, client = false) {
  const visitColumns = columnsFor(VISIT_COLUMNS, client)
  const photoColumns = columnsFor(PHOTO_COLUMNS, client)
  const header = [...headers(visitColumns), ...headers(photoColumns)]
  const photoCells = (v, p) => photoColumns.map(([, value]) => value(p, v))
  const line = { topBorderStyle: 'thin', topBorderColor: '#cbd5e1' }
  const plural = (n, word) => `${n.toLocaleString('en-IN')} ${word}${n === 1 ? '' : 's'}`
  const sum = (list, f) => list.reduce((n, v) => n + (f(v) ?? 0), 0).toLocaleString('en-IN')
  const styled = (v, style) => (v != null && typeof v === 'object' ? { ...v, ...style } : { value: v === '' ? null : v, ...style })

  return byClass(visits).map((g) => ({
    name: g.title,
    rows: [
      header,
      [
        {
          value: `${g.title}  ·  ${plural(g.visits.length, 'visit')}  ·  Student count ${sum(g.visits, (v) => v.studentCount)}  ·  Unique students ${sum(g.visits, (v) => v.headcount)}  ·  ${plural(g.visits.flatMap((v) => photosOf(v, client)).length, 'photo')}`,
          columnSpan: header.length,
          fontWeight: 'bold',
          textColor: '#ffffff',
          backgroundColor: '#002f85',
        },
        ...Array(header.length - 1).fill(null),
      ],
      ...g.visits.flatMap((v) => {
        const photos = photosOf(v, client)
        const rowSpan = photos.length > 1 ? photos.length : undefined
        const details = visitColumns.map(([, value]) => styled(value(v, client), { ...line, rowSpan, alignVertical: 'top' }))
        const first = photos.length ? photoCells(v, photos[0]) : photoColumns.map(() => null)
        return [
          [...details, ...first.map((c) => styled(c, line))],
          ...photos.slice(1).map((p) => [...visitColumns.map(() => null), ...photoCells(v, p)]),
        ]
      }),
    ],
  }))
}
