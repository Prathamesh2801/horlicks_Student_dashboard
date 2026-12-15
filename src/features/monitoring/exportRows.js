import { AUDIT, CLASS_CATEGORIES, REVIEW } from '../../constants/visit'

// Excel / CSV rows ([header, ...rows]) for the Reports page.

// prettier-ignore
const VISIT_HEADER = ['Visit ID', 'Date', 'School', 'District', 'Village', 'UDISE code', 'School type', 'Class category', 'Ground Team', 'POC name', 'POC contact',
  'Review', 'Audit', 'Audit remark', 'Audited by', 'Audited at', 'Photos', 'Unique students', 'Count corrected by Admin', 'Student count', 'Collateral count',
  'Faces (incl. repeats)', 'AI photos failed', 'Latitude', 'Longitude', 'Uploaded']
// prettier-ignore
const visitCells = (v) => [
  v.id, v.date, v.schoolName, v.cityName, v.village, v.udise, v.schoolType, v.classCategory, v.staffName, v.pocName, v.pocContact,
  REVIEW[v.review]?.label, AUDIT[v.audit?.status ?? 'none'].label, v.audit?.remark, v.audit?.by, v.audit?.at, v.photoCount, v.headcount,
  v.headcountManual ? 'Yes' : '', v.studentCount, v.collateralCount, v.facesSeen, v.aiFailed, v.lat, v.lng, v.submittedAt,
]

// Full link (Excel needs absolute URLs; photos through the proxy are relative).
const absolute = (url) => (url ? new URL(url, window.location.href).href : '')

const PHOTO_HEADER = ['Photo', 'Photo category', 'Shown to client', '★ Best', 'Photo link', 'Photo latitude', 'Photo longitude', 'Accuracy (m)', 'Taken at', 'GPS from']
const PHOTO_TYPE = { headcount: 'Headcount (AI)', common: 'School (shared)' }
// GPS: the photo's own, else the visit's.
const photoCells = (v, p) => {
  const own = p.lat != null
  return [
    PHOTO_TYPE[p.type] ?? 'Normal', p.category, p.show ? 'Yes' : 'No', p.best ? 'Yes' : '', { link: absolute(p.url), text: 'Open photo' },
    own ? p.lat : v.lat, own ? p.lng : v.lng, own ? p.accuracy : null, p.takenAt, own ? 'Photo' : 'Visit',
  ]
}
// School photos (v1.30) are shared by the school, so they repeat on each of its visits.
const photosOf = (v) => [...v.photos, ...(v.commonPhotos ?? [])]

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
export const visitRows = (visits) => [VISIT_HEADER, ...byClass(visits).flatMap((g) => g.visits.map(visitCells))]

// Excel: one sheet per class category. A totals row, then each visit's details once (merged down) with its photos beside it,
// one photo per row.
// ponytail: S3 links from the server are temporary signed URLs (S3_URL_EXPIRY), so links in an old export stop working.
export function visitSheets(visits) {
  const header = [...VISIT_HEADER, ...PHOTO_HEADER]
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
          value: `${g.title}  ·  ${plural(g.visits.length, 'visit')}  ·  Student count ${sum(g.visits, (v) => v.studentCount)}  ·  Unique students ${sum(g.visits, (v) => v.headcount)}  ·  ${plural(g.visits.flatMap(photosOf).length, 'photo')}`,
          columnSpan: header.length,
          fontWeight: 'bold',
          textColor: '#ffffff',
          backgroundColor: '#002f85',
        },
        ...Array(header.length - 1).fill(null),
      ],
      ...g.visits.flatMap((v) => {
        const photos = photosOf(v)
        const rowSpan = photos.length > 1 ? photos.length : undefined
        const details = visitCells(v).map((c) => styled(c, { ...line, rowSpan, alignVertical: 'top' }))
        const first = photos.length ? photoCells(v, photos[0]) : PHOTO_HEADER.map(() => null)
        return [
          [...details, ...first.map((c) => styled(c, line))],
          ...photos.slice(1).map((p) => [...VISIT_HEADER.map(() => null), ...photoCells(v, p)]),
        ]
      }),
    ],
  }))
}
