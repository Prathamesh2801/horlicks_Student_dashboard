import { useState } from 'react'
import {
  MdCancel,
  MdCheckCircle,
  MdEventAvailable,
  MdGroups,
  MdHourglassTop,
  MdSchool,
  MdSensors,
  MdVerified,
} from 'react-icons/md'
import { LoadError, StaleBanner } from '../../../components/table'
import { Card } from '../../../components/ui'
import { CLASS_CATEGORIES } from '../../../constants/visit'
import { formatNumber } from '../../../utils/format'

const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0)

// One number with its label. Status tiles carry an icon + label, never colour alone.
function Tile({ label, value, sub, icon: Icon, tone }) {
  return (
    <div className="rounded-xl bg-white p-4 ring-1 ring-gray-200">
      <div className="flex items-center gap-2 text-sm text-gray-600">
        <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="size-4" />
        </span>
        {label}
      </div>
      <p className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">{formatNumber(value)}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-500">{sub}</p>}
    </div>
  )
}

function Group({ title, note, children, className = '' }) {
  return (
    <section className={className}>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {title}
        {note && <span className="ml-1 font-normal normal-case tracking-normal text-gray-400">· {note}</span>}
      </h3>
      {children}
    </section>
  )
}

// Thin share bar (one hue = magnitude); the number sits beside it in text colour.
function Share({ value, total, label }) {
  const p = pct(value, total)
  return (
    <div className="flex items-center gap-2" title={`${label}: ${formatNumber(value)} of ${formatNumber(total)} (${p}%)`}>
      <div className="h-2 w-24 overflow-hidden rounded-full bg-brand-100">
        <div className="h-full rounded-full bg-brand-700" style={{ width: `${p}%` }} />
      </div>
      <span className="w-9 text-right text-xs tabular-nums text-gray-600">{p}%</span>
    </div>
  )
}

function Skeleton() {
  return (
    <div className="grid animate-pulse gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading summary">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className={`h-28 rounded-xl bg-gray-200/70 ${i === 0 ? 'sm:col-span-2' : ''}`} />
      ))}
    </div>
  )
}

const num = 'px-3 py-2.5 text-right tabular-nums'

function ClassTable({ s }) {
  const sum = s.classes.reduce((n, c) => n + c.sessions, 0)
  return (
    <Card className="overflow-hidden">
      <div className="px-5 pt-4">
        <h2 className="font-bold">Sessions by class</h2>
        <p className="text-xs text-gray-500">One visit is one session. Audit columns count only audit-approved visits.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="mt-2 w-full min-w-max text-sm">
          <thead className="bg-page text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-5 py-2.5 text-left">Class</th>
              <th className={num}>Sessions</th>
              <th className={num}>Students</th>
              <th className="px-3 py-2.5 text-left">Share of students</th>
              <th className={num}>Audit-approved sessions</th>
              <th className={`${num} pr-5`}>Audit-approved students</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {s.classes.map((c) => (
              <tr key={c.label}>
                <td className="px-5 py-2.5 font-semibold">{c.label}</td>
                <td className={num}>{formatNumber(c.sessions)}</td>
                <td className={`${num} font-semibold`}>{formatNumber(c.students)}</td>
                <td className="px-3 py-2.5">
                  <Share value={c.students} total={s.total.students} label={c.label} />
                </td>
                <td className={num}>{formatNumber(c.auditSessions)}</td>
                <td className={`${num} pr-5`}>{formatNumber(c.auditStudents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-gray-200 font-bold">
            <tr>
              <td className="px-5 py-2.5">Grand total</td>
              <td className={num}>{formatNumber(s.total.sessions)}</td>
              <td className={num}>{formatNumber(s.total.students)}</td>
              <td />
              <td className={num}>{formatNumber(s.total.auditSessions)}</td>
              <td className={`${num} pr-5`}>{formatNumber(s.total.auditStudents)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {s.total.sessions > sum && (
        <p className="px-5 py-2.5 text-xs text-gray-500">
          The grand total includes {formatNumber(s.total.sessions - sum)} session(s) without a class category.
        </p>
      )}
    </Card>
  )
}

function DistrictTable({ s, client, district }) {
  const [all, setAll] = useState(false)
  const active = s.districts.filter((d) => d.sessions)
  const auditSessions = s.districts.some((d) => d.auditSessions != null) // server v1.34+
  const rows = all ? s.districts : active
  const th = 'border-b border-gray-200 px-3 py-2.5 leading-tight'
  const totals = (f) => formatNumber(s.districts.reduce((n, d) => n + f(d), 0))
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-2 px-5 pt-4">
        <div>
          <h2 className="font-bold">Sessions by district</h2>
          <p className="text-xs text-gray-500">
            {active.length} of {s.districts.length} districts have sessions{!client && ' · Ground Team = different people who ran a session there'}
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="size-4 accent-brand-700" />
          Show districts with no sessions
        </label>
      </div>
      <div className="overflow-x-auto">
        {/* Long headers wrap (leading-tight) so all columns fit a laptop screen; it scrolls sideways below that. */}
        <table className="mt-2 w-full min-w-[56rem] text-sm">
          <thead className="bg-page text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr>
              <th rowSpan={2} className={`${th} pl-5 text-left`}>District</th>
              {!client && <th rowSpan={2} className={`${th} w-20 text-right`}>Ground Team</th>}
              {CLASS_CATEGORIES.map((c) => (
                <th key={c.value} colSpan={2} className={`${th} border-x text-center`}>
                  Class {c.label}
                </th>
              ))}
              <th rowSpan={2} className={`${th} w-20 text-right`}>Total sessions</th>
              <th rowSpan={2} className={`${th} text-right`}>Students</th>
              {auditSessions && <th rowSpan={2} className={`${th} w-28 text-right`}>Audit-approved sessions</th>}
              <th rowSpan={2} className={`${th} w-28 pr-5 text-right`}>Audit-approved students</th>
            </tr>
            <tr>
              {CLASS_CATEGORIES.flatMap((c) => [
                <th key={`${c.value}s`} className={`${th} border-l text-right`}>Sessions</th>,
                <th key={`${c.value}t`} className={`${th} border-r text-right`}>Students</th>,
              ])}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((d) => (
              <tr key={d.district} className={d.district === district ? 'bg-brand-50' : d.sessions ? '' : 'text-gray-400'}>
                <td className="px-3 py-2.5 pl-5 font-semibold">{d.district}</td>
                {!client && <td className={num}>{formatNumber(d.communicators)}</td>}
                {d.classes.flatMap((c, i) => [
                  <td key={`${i}s`} className={`${num} border-l border-gray-100`}>{formatNumber(c.sessions)}</td>,
                  <td key={`${i}t`} className={`${num} border-r border-gray-100`}>{formatNumber(c.students)}</td>,
                ])}
                <td className={`${num} font-bold`}>{formatNumber(d.sessions)}</td>
                <td className={`${num} font-semibold`}>{formatNumber(d.students)}</td>
                {auditSessions && <td className={num}>{formatNumber(d.auditSessions)}</td>}
                <td className={`${num} pr-5`}>{formatNumber(d.auditStudents)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={12} className="px-5 py-6 text-center text-sm text-gray-500">
                  No sessions in this period.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot className="border-t-2 border-gray-200 font-bold">
            <tr>
              <td className="px-3 py-2.5 pl-5">Total</td>
              {!client && <td className={num} />}
              {CLASS_CATEGORIES.flatMap((c, i) => [
                <td key={`${i}s`} className={`${num} border-l border-gray-100`}>{totals((d) => d.classes[i].sessions)}</td>,
                <td key={`${i}t`} className={`${num} border-r border-gray-100`}>{totals((d) => d.classes[i].students)}</td>,
              ])}
              <td className={num}>{totals((d) => d.sessions)}</td>
              <td className={num}>{totals((d) => d.students)}</td>
              {auditSessions && <td className={num}>{totals((d) => d.auditSessions)}</td>}
              <td className={`${num} pr-5`}>{totals((d) => d.auditStudents)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  )
}

// Dashboard summary from the server (GET /Admin/dashboard.php, v1.32): numbers, sessions by class, sessions by district.
// client = Client / Auditor (approved visits only; no review or Ground Team numbers). district = row to highlight.
// res = useAsync() result of getDashboardSummary. scope = what the numbers cover, e.g. "This month · all districts".
export default function SummarySections({ res, client, district, scope }) {
  const { data: s, error, reload } = res
  if (error && !s) return <LoadError message={error} onRetry={reload} />
  if (!s) return <Skeleton />
  const k = s.kpi
  // For the Admin this equals Students reached, so only Client / Auditor get it. Never say here which visits it counts.
  const live = client && k.liveStudents != null
  return (
    <div className={`space-y-5 transition-opacity sm:space-y-6 ${res.refreshing ? 'opacity-70' : ''}`}>
      {error && <StaleBanner message={error} onRetry={reload} />}

      <Group title="Reach" note={scope}>
        <div className={`grid gap-3 ${live ? 'sm:grid-cols-3 xl:grid-cols-5' : 'sm:grid-cols-2 xl:grid-cols-4'}`}>
          {/* Hero: the one number the dashboard leads with. */}
          <div className={`rounded-xl bg-brand-700 p-5 text-white ${live ? 'sm:col-span-3 xl:col-span-2' : 'sm:col-span-2'}`}>
            <p className="flex items-center gap-2 text-sm text-white/80">
              <MdGroups className="size-5" /> Students reached
            </p>
            <p className="mt-1 text-5xl font-bold">{formatNumber(k.students)}</p>
            <p className="mt-2 text-sm text-white/80">
              Student count from {formatNumber(s.total.sessions)} sessions · {formatNumber(k.studentsAI)} unique students counted by AI
              (added up per session)
            </p>
          </div>
          {live && (
            <Tile label="Live students" value={k.liveStudents} sub="student count, all sessions held" icon={MdSensors} tone="bg-green-50 text-green-600" />
          )}
          <Tile label="Schools covered" value={k.schools} sub="different UDISE codes" icon={MdSchool} tone="bg-accent-50 text-accent-600" />
          <Tile
            label="Sessions"
            value={s.total.sessions}
            sub={client ? 'school visits' : 'waiting + approved visits'}
            icon={MdEventAvailable}
            tone="bg-brand-100 text-brand-700"
          />
        </div>
      </Group>

      <div className={`grid gap-5 ${client ? '' : 'xl:grid-cols-[3fr_4fr]'}`}>
        {!client && (
          <Group title="Admin review">
            <div className="grid grid-cols-3 gap-3">
              <Tile label="Waiting" value={k.reviewWaiting} sub="schools" icon={MdHourglassTop} tone="bg-amber-50 text-amber-600" />
              <Tile label="Approved" value={k.reviewApproved} sub="schools" icon={MdCheckCircle} tone="bg-green-50 text-green-600" />
              <Tile label="Rejected" value={k.reviewRejected} sub="schools" icon={MdCancel} tone="bg-red-50 text-red-600" />
            </div>
          </Group>
        )}
        <Group title="Audit">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile label="Not audited" value={k.auditWaiting} sub="schools" icon={MdHourglassTop} tone="bg-gray-100 text-gray-600" />
            <Tile label="Approved" value={k.auditApproved} sub="schools" icon={MdCheckCircle} tone="bg-green-50 text-green-600" />
            <Tile label="Rejected" value={k.auditRejected} sub="schools" icon={MdCancel} tone="bg-red-50 text-red-600" />
            <Tile label="Students" value={k.auditStudents} sub="in approved audits" icon={MdVerified} tone="bg-brand-100 text-brand-700" />
          </div>
        </Group>
      </div>

      <ClassTable s={s} />
      <DistrictTable s={s} client={client} district={district} />
    </div>
  )
}
