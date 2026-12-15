import { api } from './client'

// Server: GET /Admin/dashboard.php (v1.32) summary sections, for Admin, Client and Auditor.
// Executed = every visit that is not Rejected; one visit = one session. Schools = different UDISE codes.
// Client / Auditor are counted from approved visits only (their review numbers are 0).
// ponytail: the Admin reply also carries Recent_Visits, Targets, AI_Queue…; the app gets those elsewhere for now.
const DASHBOARD = '/Admin/dashboard.php'
const CLASS_KEYS = ['1_3', '4_6', '7_9']

// { dateFrom, dateTo } (YYYY-MM-DD, both optional = all time)
export async function getDashboardSummary({ dateFrom, dateTo } = {}) {
  const d = await api.get(DASHBOARD, { params: { date_from: dateFrom || undefined, date_to: dateTo || undefined } })
  const k = d.KPI_Cards ?? {}
  const classes = (d.Sessions_By_Class ?? []).map((c) => ({
    label: c.Class,
    sessions: c.Total_Sessions ?? 0,
    students: c.Total_Students ?? 0,
    auditSessions: c.Auditor_Approved_Sessions ?? 0,
    auditStudents: c.Auditor_Approved_Students ?? 0,
  }))
  return {
    kpi: {
      liveStudents: k.Live_Students ?? null, // v1.35, all executed visits for every role; null = older server
      schools: k.Total_Executed_Schools ?? 0,
      students: k.Total_Executed_Students_Manual ?? 0,
      studentsAI: k.Total_Executed_Students_AI ?? 0,
      reviewWaiting: k.Pending_Admin_Review_Schools ?? 0,
      reviewApproved: k.Admin_Approved_Schools ?? 0,
      reviewRejected: k.Admin_Rejected_Schools ?? 0,
      auditWaiting: k.Pending_Audit_Schools ?? 0,
      auditApproved: k.Auditor_Approved_Schools ?? 0,
      auditRejected: k.Auditor_Disapproved_Schools ?? 0,
      auditStudents: k.Auditor_Approved_Students ?? 0,
    },
    // Class 1–3, 4–6, 7–9; the "Grand Total" row also counts visits without a class category.
    classes: classes.filter((c) => c.label !== 'Grand Total'),
    total: classes.find((c) => c.label === 'Grand Total') ?? { sessions: 0, students: 0, auditSessions: 0, auditStudents: 0 },
    districts: (d.Sessions_By_District ?? []).map((r) => ({
      district: r.District,
      communicators: r.Communicators ?? 0, // different Ground Team users with an executed visit there
      classes: CLASS_KEYS.map((c) => ({ sessions: r[`Sessions_Class_${c}`] ?? 0, students: r[`Students_Class_${c}`] ?? 0 })),
      sessions: r.Total_Sessions ?? 0,
      students: r.Total_Executed_Students ?? 0,
      auditSessions: r.Total_Auditor_Approved_Sessions ?? null, // v1.34; null = older server
      auditStudents: r.Total_Auditor_Approved_Students ?? 0,
    })),
  }
}
