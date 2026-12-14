// School catalog (server v1.30): visits grouped by UDISE code. Built from the visit list; the server has no school list.
const key = (udise) => udise?.trim().toUpperCase() || null
const has = (school, category) => school.commonPhotos.some((p) => p.category === category)

// visits: newest first (listVisits). Returns { schools, noUdise } with one row per UDISE code.
export function groupSchools(visits) {
  const map = new Map()
  let noUdise = 0
  for (const v of visits ?? []) {
    const k = key(v.udise)
    if (!k) {
      noUdise++
      continue
    }
    let s = map.get(k)
    if (!s) {
      // First (newest) visit gives the name, place and the school's shared photos.
      s = { udise: k, schoolName: v.schoolName, district: v.district ?? v.cityName, village: v.village, names: new Set(),
        visits: [], approved: 0, waiting: 0, lastDate: v.date, students: 0, headcount: 0, commonPhotos: v.commonPhotos ?? [] }
      map.set(k, s)
    }
    s.names.add(v.schoolName)
    s.visits.push(v)
    if (v.review === 'approved') s.approved++
    if (v.review === 'waiting') s.waiting++
    s.students += v.studentCount ?? 0
    s.headcount += v.headcount ?? 0
  }
  const schools = [...map.values()].map((s) => ({
    ...s,
    names: [...s.names],
    board: has(s, 'School Board Photo'),
    udisePhoto: has(s, 'UDISE Code Photo'),
  }))
  return { schools, noUdise }
}

// One school by its UDISE code, or null.
export const findSchool = (visits, udise) => groupSchools((visits ?? []).filter((v) => key(v.udise) === key(udise))).schools[0] ?? null

export const SCHOOL_FILTERS = { city: '', photos: '' }
export const SCHOOL_PHOTO_FILTERS = [
  { value: 'missing-board', label: 'No School Board photo' },
  { value: 'missing-udise', label: 'No UDISE Code photo' },
  { value: 'missing', label: 'Missing any school photo' },
  { value: 'complete', label: 'Both school photos' },
]
export const schoolMatches = (s, f) =>
  (!f.city || s.district === f.city) &&
  (!f.photos ||
    { 'missing-board': !s.board, 'missing-udise': !s.udisePhoto, missing: !s.board || !s.udisePhoto, complete: s.board && s.udisePhoto }[f.photos])
