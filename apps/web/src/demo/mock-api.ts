import {
  DEMO_USERS,
  HOSPITAL,
  PORTAL_LOGIN,
  appointments,
  dayKey,
  doctors,
  inventory,
  invoices,
  isoOffset,
  notifications,
  patients,
  procedures,
  staff,
  treatments,
  type DemoUser,
} from './data'

/**
 * A pretend backend for demo mode: answers /api/* from the sample data in
 * data.ts so the whole interface can be explored with no server or database.
 * Changes (new patients, appointments) live in memory until the page reloads.
 */

const KEY = 'demo.session'
const PORTAL_KEY = 'demo.portal'
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })

const currentUser = (): DemoUser | null => {
  try {
    const id = localStorage.getItem(KEY)
    return DEMO_USERS.find((u) => u.id === id) ?? null
  } catch {
    return null
  }
}
const publicUser = (u: DemoUser) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  hospitalId: u.hospitalId,
  emailVerified: true,
  image: null,
  createdAt: isoOffset(-400),
  updatedAt: isoOffset(-1),
})
const sessionFor = (u: DemoUser) => ({
  session: {
    id: `s-${u.id}`,
    userId: u.id,
    token: 'demo-token',
    expiresAt: isoOffset(7),
    createdAt: isoOffset(0),
    updatedAt: isoOffset(0),
  },
  user: publicUser(u),
})
const portalPatient = () => (localStorage.getItem(PORTAL_KEY) ? patients[0] : null)

const page = <T>(
  rows: T[],
  url: URL,
  key: string,
  pagesKey: 'totalPages' | 'pages' = 'totalPages'
) => {
  const p = Math.max(1, Number(url.searchParams.get('page') ?? 1))
  const limit = Math.max(1, Number(url.searchParams.get('limit') ?? 10))
  const total = rows.length
  return {
    [key]: rows.slice((p - 1) * limit, p * limit),
    pagination: { page: p, limit, total, [pagesKey]: Math.ceil(total / limit) },
  }
}
const text = (url: URL) =>
  (url.searchParams.get('search') ?? url.searchParams.get('q') ?? '').toLowerCase()
const money = (n: number) => Math.round(n)

function dashboardStats() {
  const today = appointments.filter((a) => a.scheduledDate.slice(0, 10) === dayKey(0))
  const paid = invoices.filter((i) => i.status === 'PAID')
  const byStatus = new Map<string, number>()
  appointments.forEach((a) => byStatus.set(a.status, (byStatus.get(a.status) ?? 0) + 1))
  return {
    overview: {
      totalPatients: patients.length,
      newPatientsThisMonth: 6,
      patientGrowth: 12.5,
      todayAppointments: today.length,
      thisMonthAppointments: 86,
      appointmentGrowth: 8.2,
      pendingAppointments: 14,
      pendingAppointmentsToday: today.filter((a) => a.status !== 'COMPLETED').length,
      completedAppointmentsToday: today.filter((a) => a.status === 'COMPLETED').length,
      thisMonthRevenue: 284500,
      todayRevenue: 18700,
      revenueGrowth: 15.4,
      pendingPayments: money(invoices.reduce((s, i) => s + i.balanceAmount, 0)),
      totalRevenue: money(paid.reduce((s, i) => s + i.totalAmount, 0) * 12),
    },
    charts: {
      last7DaysRevenue: [-6, -5, -4, -3, -2, -1, 0].map((d, i) => ({
        date: dayKey(d),
        revenue: [12400, 18900, 9600, 22100, 15800, 26300, 18700][i],
      })),
      last6MonthsRevenue: ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, i) => ({
        month: m,
        revenue: [188000, 214000, 197000, 246000, 261000, 284500][i],
      })),
      appointmentsByStatus: [...byStatus].map(([status, count]) => ({ status, count })),
      topProcedures: procedures
        .slice(0, 5)
        .map((p, i) => ({ name: p.name, count: 32 - i * 5, revenue: (32 - i * 5) * p.basePrice })),
    },
    recentActivity: {
      upcomingAppointments: appointments
        .filter((a) => a.scheduledDate >= isoOffset(0).slice(0, 10))
        .slice(0, 6)
        .map((a) => ({
          id: a.id,
          patientName: `${a.patient.firstName} ${a.patient.lastName}`,
          doctorName: `Dr. ${a.doctor.firstName} ${a.doctor.lastName}`,
          date: a.scheduledDate,
          time: a.scheduledTime,
          type: a.appointmentType,
          status: a.status,
        })),
      lowStockItems: inventory
        .filter((i) => i.currentStock < i.minimumStock)
        .map((i) => ({
          id: i.id,
          name: i.name,
          currentStock: i.currentStock,
          minimumStock: i.minimumStock,
          unit: i.unit,
        })),
    },
  }
}

function patientDetail(id: string) {
  const p = patients.find((x) => x.id === id)
  if (!p) return null
  const appts = appointments.filter((a) => a.patientId === id)
  const trts = treatments.filter((t) => t.patient.id === id)
  const invs = invoices
    .filter((i) => i.patient.id === id)
    .map((i) => ({
      ...i,
      invoiceNumber: i.invoiceNo,
      payments: i.paidAmount
        ? [
            {
              id: `${i.id}-pay`,
              amount: i.paidAmount,
              paymentMethod: 'UPI',
              paymentDate: i.createdAt,
            },
          ]
        : [],
    }))
  return {
    ...p,
    alternatePhone: '',
    occupation: 'Engineer',
    emergencyContactName: 'Family Member',
    emergencyContactPhone: '9000000000',
    emergencyContactRelation: 'Spouse',
    medicalHistory: {
      hasAllergies: false,
      drugAllergies: null,
      foodAllergies: null,
      materialAllergies: null,
      hasDiabetes: false,
      diabetesType: null,
      hasHypertension: false,
      hasHeartDisease: false,
      heartCondition: null,
      hasBleedingDisorder: false,
      hasAsthma: false,
      hasThyroid: false,
      thyroidType: null,
      hasHepatitis: false,
      hepatitisType: null,
      hasHiv: false,
      hasEpilepsy: false,
      isPregnant: false,
      otherConditions: null,
      currentMedications: null,
    },
    appointments: appts,
    treatments: trts,
    invoices: invs,
    documents: [],
    _count: {
      appointments: appts.length,
      treatments: trts.length,
      invoices: invs.length,
      documents: 0,
    },
  }
}

type Ctx = { method: string; url: URL; match: RegExpMatchArray; body: any; user: DemoUser | null }
type Handler = (c: Ctx) => Response | unknown
const routes: Array<[string, RegExp, Handler]> = []
const on = (method: string, path: RegExp, h: Handler) => routes.push([method, path, h])

// --- auth (JWT sign-in endpoints) --------------------------------------------
on('POST', /^\/api\/auth\/sign-in\/email$/, ({ body }) => {
  const u = DEMO_USERS.find(
    (x) =>
      x.email ===
        String(body?.email ?? '')
          .trim()
          .toLowerCase() && x.password === body?.password
  )
  if (!u)
    return json({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }, 401)
  localStorage.setItem(KEY, u.id)
  return json({ redirect: false, token: 'demo-token', user: publicUser(u) })
})
on('GET', /^\/api\/auth\/get-session$/, ({ user }) => json(user ? sessionFor(user) : null))
on('POST', /^\/api\/auth\/sign-out$/, () => {
  localStorage.removeItem(KEY)
  return json({ success: true })
})

// --- loaders (the former server layouts / pages) -----------------------------
on('GET', /^\/api\/loaders\/root$/, ({ user }) =>
  json({ redirect: user ? '/dashboard' : '/login' })
)
on('GET', /^\/api\/loaders\/dashboard-layout$/, ({ user }) =>
  json(
    user
      ? {
          data: {
            currency: 'INR',
            user: { name: user.name, email: user.email, role: user.role },
            hospital: { name: HOSPITAL.name, plan: HOSPITAL.plan, logo: null },
          },
        }
      : { redirect: '/login' }
  )
)
on('GET', /^\/api\/loaders\/onboarding-layout$/, ({ user }) =>
  json(user ? { redirect: '/dashboard' } : { redirect: '/login' })
)
on('GET', /^\/api\/loaders\/portal-layout$/, () => {
  const p = portalPatient()
  return json(
    p
      ? {
          data: {
            currency: 'INR',
            patient: {
              name: `${p.firstName} ${p.lastName}`,
              patientId: p.patientId,
              phone: p.phone,
            },
            hospital: { name: HOSPITAL.name, logo: null, slug: HOSPITAL.slug },
          },
        }
      : { redirect: '/portal/login' }
  )
})
on('GET', /^\/api\/loaders\/settings-profile$/, ({ user }) =>
  json(
    user
      ? {
          data: {
            name: user.name,
            email: user.email,
            locale: null,
            hospitalLocale: 'en-IN',
            currency: 'INR',
            policy: {
              minLength: 8,
              requireUppercase: false,
              requireNumber: true,
              requireSymbol: false,
            },
          },
        }
      : { redirect: '/login' }
  )
)
on('GET', /^\/api\/loaders\/portal-profile$/, () =>
  json(
    portalPatient()
      ? { data: { locale: null, hospitalLocale: 'en-IN', currency: 'INR' } }
      : { redirect: '/portal/login' }
  )
)
on('GET', /^\/api\/loaders\/pay\/([^/]+)$/, ({ match }) => {
  const inv = invoices.find((i) => i.balanceAmount > 0)!
  return json({
    data: {
      token: match[1],
      locale: 'en-IN',
      currency: 'INR',
      hospital: {
        name: HOSPITAL.name,
        logo: null,
        phone: HOSPITAL.phone,
        email: HOSPITAL.email,
        address: HOSPITAL.address,
        city: HOSPITAL.city,
        state: HOSPITAL.state,
      },
      invoice: {
        id: inv.id,
        invoiceNo: inv.invoiceNo,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        balanceAmount: inv.balanceAmount,
      },
      patient: {
        name: `${inv.patient.firstName} ${inv.patient.lastName}`,
        phone: inv.patient.phone,
      },
      amount: inv.balanceAmount,
      isExpired: false,
      isUsed: false,
      isPaid: false,
    },
  })
})

// --- patient portal login -----------------------------------------------------
on('POST', /^\/api\/patient-portal\/auth\/send-otp$/, () =>
  json({ success: true, message: `Demo OTP is ${PORTAL_LOGIN.otp}` })
)
on('POST', /^\/api\/patient-portal\/auth\/verify-otp$/, ({ body }) => {
  if (String(body?.otp ?? body?.code ?? '') !== PORTAL_LOGIN.otp)
    return json({ error: 'Invalid OTP' }, 400)
  localStorage.setItem(PORTAL_KEY, '1')
  return json({ success: true })
})
on('POST', /^\/api\/patient-portal\/auth\/logout$/, () => {
  localStorage.removeItem(PORTAL_KEY)
  return json({ success: true })
})

// --- clinic data ----------------------------------------------------------------
on('GET', /^\/api\/dashboard\/stats$/, () => json({ success: true, data: dashboardStats() }))
on('GET', /^\/api\/notifications$/, () =>
  json({
    notifications,
    unreadCount: notifications.filter((n) => !n.isRead).length,
    nextCursor: null,
  })
)
on('GET', /^\/api\/search$/, ({ url }) => {
  const q = text(url)
  if (!q) return json({ patients: [], appointments: [], invoices: [], staff: [], treatments: [] })
  return json({
    patients: patients
      .filter((p) =>
        `${p.firstName} ${p.lastName} ${p.patientId} ${p.phone}`.toLowerCase().includes(q)
      )
      .slice(0, 5),
    appointments: [],
    invoices: [],
    staff: [],
    treatments: [],
  })
})

on('GET', /^\/api\/patients$/, ({ url }) => {
  const q = text(url)
  const rows = q
    ? patients.filter((p) =>
        `${p.firstName} ${p.lastName} ${p.patientId} ${p.phone} ${p.email}`
          .toLowerCase()
          .includes(q)
      )
    : patients
  return json(page(rows, url, 'patients'))
})
on('POST', /^\/api\/patients$/, ({ body }) => {
  const n = patients.length + 1
  const p = {
    ...patients[0],
    ...body,
    id: `p-${n}`,
    patientId: `PT-${1000 + n}`,
    firstName: body?.firstName ?? 'New',
    lastName: body?.lastName ?? 'Patient',
    createdAt: isoOffset(0),
  }
  patients.unshift(p)
  return json({ success: true, patient: p }, 201)
})
on('GET', /^\/api\/patients\/([^/]+)$/, ({ match }) => {
  const patient = patientDetail(match[1])
  return patient ? json({ success: true, patient }) : json({ error: 'Patient not found' }, 404)
})
on('GET', /^\/api\/patients\/[^/]+\/timeline$/, () =>
  json({
    success: true,
    events: [],
    timeline: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
  })
)

on('GET', /^\/api\/appointments$/, ({ url }) => {
  let rows = appointments
  const status = url.searchParams.get('status')
  const date = url.searchParams.get('date')
  const from = url.searchParams.get('startDate') ?? url.searchParams.get('from')
  const to = url.searchParams.get('endDate') ?? url.searchParams.get('to')
  if (status && status !== 'all') rows = rows.filter((a) => a.status === status)
  if (date) rows = rows.filter((a) => a.scheduledDate.slice(0, 10) === date.slice(0, 10))
  if (from) rows = rows.filter((a) => a.scheduledDate.slice(0, 10) >= from.slice(0, 10))
  if (to) rows = rows.filter((a) => a.scheduledDate.slice(0, 10) <= to.slice(0, 10))
  const q = text(url)
  if (q)
    rows = rows.filter((a) =>
      `${a.patient.firstName} ${a.patient.lastName} ${a.appointmentNo}`.toLowerCase().includes(q)
    )
  return json(page(rows, url, 'appointments'))
})
on('POST', /^\/api\/appointments$/, ({ body }) => {
  const p = patients.find((x) => x.id === body?.patientId) ?? patients[0]
  const d = doctors.find((x) => x.id === body?.doctorId) ?? doctors[0]
  const a = {
    ...appointments[0],
    ...body,
    id: `a-${appointments.length + 1}`,
    appointmentNo: `APT-${2001 + appointments.length}`,
    status: 'SCHEDULED',
    patient: {
      id: p.id,
      patientId: p.patientId,
      firstName: p.firstName,
      lastName: p.lastName,
      phone: p.phone,
      email: p.email,
    },
    doctor: d,
  }
  appointments.unshift(a)
  return json({ success: true, appointment: a }, 201)
})
on('GET', /^\/api\/appointments\/([^/]+)$/, ({ match }) => {
  const a = appointments.find((x) => x.id === match[1])
  return a ? json({ success: true, appointment: a }) : json({ error: 'Appointment not found' }, 404)
})
on('GET', /^\/api\/appointments\/waitlist$/, () =>
  json({
    entries: [],
    total: 0,
    page: 1,
    totalPages: 0,
    summary: { active: 0, notified: 0, booked: 0 },
  })
)
on('GET', /^\/api\/staff\/doctors$/, () => json({ doctors }))
on('GET', /^\/api\/staff$/, ({ url }) => json(page(staff, url, 'staff')))
on('GET', /^\/api\/treatments$/, ({ url }) => json(page(treatments, url, 'treatments')))
on('GET', /^\/api\/invoices$/, ({ url }) => {
  const status = url.searchParams.get('status')
  const rows = status && status !== 'all' ? invoices.filter((i) => i.status === status) : invoices
  return json(page(rows, url, 'invoices'))
})
on('GET', /^\/api\/inventory\/categories$/, () => {
  const counts = new Map<string, number>()
  inventory.forEach((i) => counts.set(i.categoryName, (counts.get(i.categoryName) ?? 0) + 1))
  return json({
    success: true,
    data: [...counts].map(([name, item_count], i) => ({ id: `c-${i}`, name, item_count })),
  })
})
on('GET', /^\/api\/inventory\/items$/, ({ url }) => {
  const q = text(url)
  const rows = q
    ? inventory.filter((i) => `${i.name} ${i.sku}`.toLowerCase().includes(q))
    : inventory
  return json({
    success: true,
    data: page(rows, url, 'data', 'pages').data,
    pagination: page(rows, url, 'data', 'pages').pagination,
  })
})
on('GET', /^\/api\/billing\/reports$/, ({ url }) => {
  const type = url.searchParams.get('type')
  const total = invoices.reduce((s, i) => s + i.totalAmount, 0)
  const collected = invoices.reduce((s, i) => s + i.paidAmount, 0)
  if (type === 'outstanding')
    return json({
      aging: {
        current: { amount: 18400, count: 4 },
        days1_30: { amount: 12600, count: 3 },
        days31_60: { amount: 6400, count: 2 },
        days61_90: { amount: 3200, count: 1 },
        over90: { amount: 1500, count: 1 },
      },
      totals: {
        totalOutstanding: total - collected,
        invoiceCount: invoices.filter((i) => i.balanceAmount > 0).length,
      },
    })
  return json({
    summary: {
      totalBilled: total,
      totalDiscounts: 0,
      invoiceCount: invoices.length,
      totalCollected: collected,
      paymentCount: invoices.filter((i) => i.paidAmount > 0).length,
      totalOutstanding: total - collected,
      outstandingInvoices: invoices.filter((i) => i.balanceAmount > 0).length,
      insuranceClaimed: 42000,
      insuranceSettled: 31000,
      insuranceClaimCount: 6,
    },
    breakdowns: {
      byPaymentMethod: [
        { method: 'UPI', amount: 61200, count: 14 },
        { method: 'CARD', amount: 38400, count: 7 },
        { method: 'CASH', amount: 22900, count: 9 },
      ],
      byInvoiceStatus: ['PAID', 'PARTIAL', 'PENDING', 'OVERDUE'].map((status) => ({
        status,
        amount: invoices.filter((i) => i.status === status).reduce((s, i) => s + i.totalAmount, 0),
        count: invoices.filter((i) => i.status === status).length,
      })),
    },
  })
})
on('GET', /^\/api\/payment-plans$/, () =>
  json({
    plans: [],
    paymentPlans: [],
    data: [],
    summary: { active: 2, completed: 5, defaulted: 0, totalOutstanding: 18500 },
    pagination: { page: 1, limit: 1, total: 0, totalPages: 0 },
  })
)
on('GET', /^\/api\/crm\/dashboard$/, () =>
  json({
    memberships: { active: 42, total: 60, revenue: 126000 },
    referrals: { total: 18, converted: 11, rewarded: 9, conversionRate: '61.1' },
    loyalty: { pointsInCirculation: 84200 },
    retention: { totalActive: 310, recentVisitors: 224, rate: '72.3', atRisk: 38 },
  })
)
on('GET', /^\/api\/video\/consultations$/, () =>
  json({
    consultations: appointments.slice(0, 5).map((a, i) => ({
      id: `vc-${i + 1}`,
      status: ['SCHEDULED', 'COMPLETED', 'COMPLETED', 'SCHEDULED', 'CANCELLED'][i],
      scheduledAt: a.scheduledDate,
      startedAt: null,
      endedAt: null,
      duration: i === 1 || i === 2 ? 25 : null,
      patient: {
        id: a.patient.id,
        patientId: a.patient.patientId,
        firstName: a.patient.firstName,
        lastName: a.patient.lastName,
        phone: a.patient.phone,
      },
      doctor: a.doctor,
      appointment: { id: a.id, appointmentNo: a.appointmentNo },
    })),
    total: 5,
    page: 1,
    totalPages: 1,
    summary: { scheduled: 2, inProgress: 0, completed: 2, cancelled: 1 },
  })
)
on('GET', /^\/api\/settings\/clinic$/, () =>
  json({ success: true, data: { ...HOSPITAL, workingHours: null } })
)
on('GET', /^\/api\/password-policy$/, () =>
  json({ minLength: 8, requireUppercase: false, requireNumber: true, requireSymbol: false })
)

on('GET', /^\/api\/patient-portal\/dashboard$/, () => {
  const p = patients[0]
  return json({
    upcomingAppointments: appointments
      .filter((a) => a.patientId === p.id && a.scheduledDate >= isoOffset(0))
      .slice(0, 3)
      .concat(appointments.filter((a) => a.scheduledDate >= isoOffset(0)).slice(0, 2))
      .slice(0, 3)
      .map((a) => ({
        id: a.id,
        appointmentNo: a.appointmentNo,
        scheduledDate: a.scheduledDate,
        scheduledTime: a.scheduledTime,
        appointmentType: a.appointmentType,
        status: a.status,
        doctor: {
          firstName: a.doctor.firstName,
          lastName: a.doctor.lastName,
          specialization: a.doctor.specialization,
        },
      })),
    recentTreatments: treatments
      .slice(0, 3)
      .map((t) => ({
        id: t.id,
        treatmentNo: t.treatmentNo,
        createdAt: t.createdAt,
        status: t.status,
        procedure: { name: t.procedure.name, code: t.procedure.code },
        doctor: { firstName: t.doctor.firstName, lastName: t.doctor.lastName },
      })),
    outstandingInvoices: invoices
      .filter((i) => i.balanceAmount > 0)
      .slice(0, 2)
      .map((i) => ({
        id: i.id,
        invoiceNo: i.invoiceNo,
        totalAmount: i.totalAmount,
        balanceAmount: i.balanceAmount,
        status: i.status,
        dueDate: i.dueDate,
      })),
    stats: { totalVisits: 14, upcomingCount: 3, totalOutstanding: 4750, outstandingCount: 2 },
  })
})

// --- more screens ----------------------------------------------------------------
const months = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
on('GET', /^\/api\/reports\/analytics$/, ({ url }) => {
  const type = url.searchParams.get('type')
  if (type === 'patient')
    return json({
      newPatients: 38,
      returningPatients: 212,
      totalPatients: patients.length * 12,
      retentionRate: 72.3,
      demographics: { male: 118, female: 164, other: 6 },
      ageGroups: [
        ['0-17', 42],
        ['18-30', 96],
        ['31-45', 88],
        ['46-60', 44],
        ['60+', 18],
      ].map(([label, count]) => ({ label, count })),
      acquisitionSources: [
        ['Walk-in', 96, 33],
        ['Referral', 84, 29],
        ['Google', 62, 22],
        ['Social media', 46, 16],
      ].map(([source, count, percentage]) => ({ source, count, percentage })),
    })
  if (type === 'clinical')
    return json({
      totalTreatments: 412,
      completedTreatments: 338,
      inProgressTreatments: 74,
      completionRate: 82,
      avgTreatmentDuration: 42,
      commonProcedures: procedures
        .slice(0, 6)
        .map((p, i) => ({ name: p.name, code: p.code, count: 90 - i * 12, successRate: 98 - i })),
      proceduresByCategory: [
        ['RESTORATIVE', 118, 29],
        ['PREVENTIVE', 96, 23],
        ['ENDODONTIC', 74, 18],
        ['ORTHODONTIC', 58, 14],
        ['ORAL_SURGERY', 66, 16],
      ].map(([category, count, percentage]) => ({ category, count, percentage })),
    })
  if (type === 'financial')
    return json({
      totalRevenue: 1390500,
      totalExpenses: 812000,
      profitMargin: 41.6,
      avgBillValue: 4380,
      collectionEfficiency: 91.2,
      revenueByMonth: months.map((month, i) => ({
        month,
        revenue: [188000, 214000, 197000, 246000, 261000, 284500][i],
        expenses: [118000, 124000, 121000, 139000, 146000, 164000][i],
        profit: [70000, 90000, 76000, 107000, 115000, 120500][i],
      })),
      paymentMethodBreakdown: [
        ['UPI', 612000, 44],
        ['CARD', 417000, 30],
        ['CASH', 361500, 26],
      ].map(([method, amount, percentage]) => ({ method, amount, percentage })),
      outstandingAmount: 42100,
    })
  return json({
    totalAppointments: 312,
    completedAppointments: 268,
    cancelledAppointments: 21,
    noShowCount: 23,
    noShowRate: 7.4,
    appointmentUtilization: 84,
    avgWaitTime: 9,
    staffProductivity: staff
      .slice(0, 4)
      .map((s, i) => ({
        staffId: s.id,
        name: `${s.firstName} ${s.lastName}`,
        role: s.user.role,
        appointmentsHandled: 96 - i * 14,
        treatmentsCompleted: 74 - i * 11,
        revenue: 410000 - i * 62000,
      })),
    inventoryTurnover: 4.2,
    lowStockItems: inventory.filter((i) => i.currentStock < i.minimumStock).length,
  })
})
on('GET', /^\/api\/payments$/, ({ url }) => {
  const rows = invoices
    .filter((i) => i.paidAmount > 0)
    .map((i, n) => ({
      id: `pay-${n + 1}`,
      paymentNo: `PAY-${7001 + n}`,
      amount: i.paidAmount,
      paymentMethod: ['UPI', 'CARD', 'CASH'][n % 3],
      paymentDate: i.createdAt,
      status: 'COMPLETED',
      transactionId: n % 3 === 2 ? null : `TXN${900100 + n}`,
      notes: null,
      refundAmount: null,
      refundDate: null,
      invoice: {
        id: i.id,
        invoiceNo: i.invoiceNo,
        totalAmount: i.totalAmount,
        patient: {
          id: i.patient.id,
          patientId: i.patient.patientId,
          firstName: i.patient.firstName,
          lastName: i.patient.lastName,
          phone: i.patient.phone,
        },
      },
    }))
  return json({
    ...page(rows, url, 'payments'),
    summary: { totalReceived: rows.reduce((s, r) => s + Number(r.amount), 0), totalRefunded: 0 },
  })
})
on('GET', /^\/api\/insurance-claims$/, ({ url }) => {
  const rows = invoices.slice(0, 6).map((i, n) => ({
    id: `cl-${n + 1}`,
    claimNumber: `CLM-${8001 + n}`,
    insuranceProvider: ['Star Health', 'HDFC ERGO', 'Niva Bupa'][n % 3],
    policyNumber: `POL-${450000 + n * 17}`,
    claimAmount: i.totalAmount,
    approvedAmount: n % 3 === 0 ? null : Math.round(i.totalAmount * 0.8),
    settledAmount: n % 3 === 2 ? Math.round(i.totalAmount * 0.8) : null,
    status: ['SUBMITTED', 'APPROVED', 'SETTLED'][n % 3],
    submittedDate: i.createdAt,
    approvedDate: null,
    settledDate: null,
    rejectionReason: null,
    denialCode: null,
    appealDeadline: null,
    appealStatus: null,
    appealDate: null,
    appealNotes: null,
    createdAt: i.createdAt,
    patient: {
      id: i.patient.id,
      patientId: i.patient.patientId,
      firstName: i.patient.firstName,
      lastName: i.patient.lastName,
      phone: i.patient.phone,
    },
    invoices: [
      {
        id: i.id,
        invoiceNo: i.invoiceNo,
        totalAmount: i.totalAmount,
        insuranceAmount: Math.round(i.totalAmount * 0.8),
      },
    ],
  }))
  return json({
    ...page(rows, url, 'claims'),
    summary: { totalClaimed: 42000, totalApproved: 33600, totalSettled: 24800 },
  })
})
on('GET', /^\/api\/pre-authorizations$/, ({ url }) => json(page([], url, 'preAuths')))
on('GET', /^\/api\/insurance-providers$/, () =>
  json(
    ['Star Health Insurance', 'HDFC ERGO Health', 'Niva Bupa'].map((name, i) => ({
      id: `ip-${i + 1}`,
      name,
      code: ['STAR', 'HDFC', 'NIVA'][i],
      contactPhone: '1800 000 000' + i,
      contactEmail: `claims@${name.split(' ')[0].toLowerCase()}.example`,
      website: null,
      claimSubmissionUrl: null,
      portalUsername: null,
      isActive: true,
      _count: { policies: 14 - i * 3 },
    }))
  )
)
on('GET', /^\/api\/treatment-plans$/, ({ url }) => {
  const rows = patients.slice(0, 8).map((p, n) => ({
    id: `tp-${n + 1}`,
    planNumber: `PLAN-${4001 + n}`,
    title: [
      'Full mouth rehabilitation',
      'Orthodontic alignment',
      'Root canal & crown',
      'Smile makeover',
    ][n % 4],
    status: ['PROPOSED', 'IN_PROGRESS', 'ACCEPTED', 'COMPLETED'][n % 4],
    estimatedCost: [24000, 35000, 15500, 48000][n % 4],
    estimatedDuration: 30 + n * 10,
    startDate: isoOffset(-n * 5),
    expectedEndDate: isoOffset(60 - n * 5),
    completedDate: null,
    consentGiven: n % 2 === 0,
    createdAt: isoOffset(-n * 6),
    patient: {
      id: p.id,
      patientId: p.patientId,
      firstName: p.firstName,
      lastName: p.lastName,
      phone: p.phone,
    },
    items: procedures
      .slice(0, 3)
      .map((pr, k) => ({
        id: `tpi-${n}-${k}`,
        priority: k + 1,
        estimatedCost: pr.basePrice,
        status: 'PLANNED',
        procedure: { id: pr.id, code: pr.code, name: pr.name, category: pr.category },
      })),
    _count: { items: 3 },
  }))
  return json(page(rows, url, 'treatmentPlans'))
})
on('GET', /^\/api\/staff\/attendance\/today$/, () => {
  const st = ['PRESENT', 'PRESENT', 'LATE', 'PRESENT', 'ON_LEAVE']
  return json({
    date: isoOffset(0),
    summary: {
      total: staff.length,
      present: 3,
      absent: 0,
      late: 1,
      halfDay: 0,
      onLeave: 1,
      notMarked: 0,
    },
    staff: staff.map((s, i) => ({
      id: s.id,
      employeeId: s.employeeId,
      firstName: s.firstName,
      lastName: s.lastName,
      todayStatus: st[i],
      clockIn: st[i] === 'ON_LEAVE' ? null : '09:0' + i,
      clockOut: null,
      attendanceNotes: null,
      user: { role: s.user.role },
    })),
  })
})
on('GET', /^\/api\/memberships\/plans$/, () =>
  json(
    [
      ['Silver', 4999, ['10% off treatments', 'Free annual checkup']],
      ['Gold', 9999, ['15% off treatments', '2 free cleanings', 'Priority booking']],
      ['Family', 17999, ['20% off treatments', '4 members', 'Free x-rays']],
    ].map(([name, price, benefits], i) => ({
      id: `mp-${i + 1}`,
      name,
      description: `${name} membership plan`,
      price,
      durationMonths: 12,
      benefits: (benefits as string[]).map((description) => ({ description })),
      maxMembers: i === 2 ? 4 : 1,
      isActive: true,
      _count: { memberships: 20 - i * 6 },
    }))
  )
)
on('GET', /^\/api\/communications\/feedback\/analytics$/, () =>
  json({
    period: '30d',
    totalSurveys: 0,
    totalResponses: 0,
    responseRate: 0,
    avgRating: 0,
    nps: { score: 0, promoters: 0, passives: 0, detractors: 0, trend: [] },
    satisfaction: { byDoctor: [], byProcedure: [], byMonth: [] },
    sentimentBreakdown: { positive: 0, neutral: 0, negative: 0 },
    wordFrequencies: [],
  })
)
on('GET', /^\/api\/staff-invites$/, () => json({ invites: [], data: [], success: true }))

// --- fallbacks -----------------------------------------------------------------
function fallback(method: string, url: URL, body: unknown) {
  if (method === 'GET' || method === 'HEAD') {
    // An empty, well-formed list under every key a page might read, so screens
    // we have no sample data for still render (as empty states).
    const last = url.pathname.split('/').filter(Boolean).pop() ?? 'items'
    const empty: unknown[] = []
    return json({
      success: true,
      data: empty,
      items: empty,
      [last]: empty,
      total: 0,
      page: 1,
      totalPages: 0,
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0, pages: 0 },
    })
  }
  return json({
    success: true,
    message: 'Saved (demo mode: changes are not stored)',
    data: body ?? {},
  })
}

const realFetch = window.fetch.bind(window)

export function installDemoApi() {
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const url = new URL(raw, window.location.origin)
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/'))
      return realFetch(input, init)

    const method = (
      init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')
    ).toUpperCase()
    let body: any
    try {
      const b =
        init?.body ??
        (typeof input === 'object' && 'text' in input ? await input.clone().text() : undefined)
      body = typeof b === 'string' ? JSON.parse(b) : undefined
    } catch {
      body = undefined
    }
    await new Promise((r) => setTimeout(r, 120)) // a little latency so loading states are visible
    const user = currentUser()
    for (const [m, re, handler] of routes) {
      const match = url.pathname.match(re)
      if (m === method && match) {
        const out = handler({ method, url, match, body, user })
        return out instanceof Response ? out : json(out)
      }
    }
    return fallback(method, url, body)
  }
}
