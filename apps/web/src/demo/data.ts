/** Sample clinic data for demo mode. Everything here is made up. */

export interface DemoUser {
  id: string
  name: string
  email: string
  password: string
  role: 'ADMIN' | 'DOCTOR' | 'RECEPTIONIST'
  hospitalId: string
}

export const HOSPITAL = {
  id: 'h-demo',
  name: 'Smile Dental Clinic',
  slug: 'smile-dental',
  plan: 'PRO',
  logo: null as string | null,
  currency: 'INR',
  locale: 'en-IN',
  phone: '+91 98765 43210',
  email: 'hello@smiledental.example',
  address: '12 MG Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  onboardingCompleted: true,
}

export const DEMO_USERS: DemoUser[] = [
  {
    id: 'u-admin',
    name: 'Dr. Anita Rao',
    email: 'admin@demo.com',
    password: 'demo1234',
    role: 'ADMIN',
    hospitalId: HOSPITAL.id,
  },
  {
    id: 'u-doctor',
    name: 'Dr. Rahul Mehta',
    email: 'doctor@demo.com',
    password: 'demo1234',
    role: 'DOCTOR',
    hospitalId: HOSPITAL.id,
  },
  {
    id: 'u-reception',
    name: 'Priya Nair',
    email: 'reception@demo.com',
    password: 'demo1234',
    role: 'RECEPTIONIST',
    hospitalId: HOSPITAL.id,
  },
]

export const PORTAL_LOGIN = { phone: '9876543210', otp: '123456' }

const day = 86_400_000
const now = Date.now()
const iso = (offsetDays: number) => new Date(now + offsetDays * day).toISOString()
const ymd = (offsetDays: number) => iso(offsetDays).slice(0, 10)

const FIRST = [
  'Aarav',
  'Diya',
  'Vihaan',
  'Ananya',
  'Arjun',
  'Isha',
  'Kabir',
  'Meera',
  'Rohan',
  'Saanvi',
  'Aditya',
  'Kavya',
  'Ishaan',
  'Riya',
  'Vivaan',
  'Pooja',
  'Karan',
  'Neha',
  'Sahil',
  'Tanvi',
  'Manav',
  'Sneha',
  'Yash',
  'Divya',
]
const LAST = [
  'Sharma',
  'Patel',
  'Reddy',
  'Iyer',
  'Gupta',
  'Nair',
  'Singh',
  'Das',
  'Kulkarni',
  'Menon',
  'Joshi',
  'Bose',
]
const CITIES = ['Bengaluru', 'Mysuru', 'Chennai', 'Hyderabad', 'Pune']
const BLOOD = ['A+', 'B+', 'O+', 'AB+', 'O-', 'A-']

export const patients = FIRST.map((firstName, i) => {
  const lastName = LAST[i % LAST.length]
  return {
    id: `p-${i + 1}`,
    patientId: `PT-${String(1001 + i)}`,
    firstName,
    lastName,
    phone: `98${String(76540000 + i * 137).padStart(8, '0')}`,
    email: `${firstName}.${lastName}@example.com`.toLowerCase(),
    gender: i % 3 === 1 ? 'FEMALE' : i % 3 === 0 ? 'MALE' : 'FEMALE',
    age: 21 + ((i * 7) % 48),
    dateOfBirth: new Date(now - (21 + ((i * 7) % 48)) * 365 * day).toISOString(),
    bloodGroup: BLOOD[i % BLOOD.length],
    city: CITIES[i % CITIES.length],
    state: 'Karnataka',
    address: `${10 + i} Park Street`,
    pincode: '560001',
    isActive: true,
    createdAt: iso(-(i * 9 + 3)),
  }
})

export const staff = [
  {
    id: 's-1',
    employeeId: 'EMP-001',
    firstName: 'Anita',
    lastName: 'Rao',
    phone: '9812300001',
    email: 'admin@demo.com',
    specialization: 'Orthodontics',
    qualification: 'MDS',
    joiningDate: iso(-900),
    isActive: true,
    user: { id: 'u-admin', role: 'ADMIN', isActive: true, email: 'admin@demo.com' },
  },
  {
    id: 's-2',
    employeeId: 'EMP-002',
    firstName: 'Rahul',
    lastName: 'Mehta',
    phone: '9812300002',
    email: 'doctor@demo.com',
    specialization: 'Endodontics',
    qualification: 'MDS',
    joiningDate: iso(-640),
    isActive: true,
    user: { id: 'u-doctor', role: 'DOCTOR', isActive: true, email: 'doctor@demo.com' },
  },
  {
    id: 's-3',
    employeeId: 'EMP-003',
    firstName: 'Sunita',
    lastName: 'Verma',
    phone: '9812300003',
    email: 'sunita@demo.com',
    specialization: 'Periodontics',
    qualification: 'BDS, MDS',
    joiningDate: iso(-420),
    isActive: true,
    user: { id: 'u-3', role: 'DOCTOR', isActive: true, email: 'sunita@demo.com' },
  },
  {
    id: 's-4',
    employeeId: 'EMP-004',
    firstName: 'Priya',
    lastName: 'Nair',
    phone: '9812300004',
    email: 'reception@demo.com',
    specialization: null,
    qualification: null,
    joiningDate: iso(-300),
    isActive: true,
    user: { id: 'u-reception', role: 'RECEPTIONIST', isActive: true, email: 'reception@demo.com' },
  },
  {
    id: 's-5',
    employeeId: 'EMP-005',
    firstName: 'Imran',
    lastName: 'Khan',
    phone: '9812300005',
    email: 'imran@demo.com',
    specialization: null,
    qualification: 'Dental Hygienist',
    joiningDate: iso(-150),
    isActive: true,
    user: { id: 'u-5', role: 'NURSE', isActive: true, email: 'imran@demo.com' },
  },
]
export const doctors = staff
  .filter((s) => s.user.role === 'DOCTOR' || s.user.role === 'ADMIN')
  .map((s) => ({
    id: s.id,
    firstName: s.firstName,
    lastName: s.lastName,
    specialization: s.specialization,
  }))

const slim = (p: (typeof patients)[number]) => ({
  id: p.id,
  patientId: p.patientId,
  firstName: p.firstName,
  lastName: p.lastName,
  phone: p.phone,
  email: p.email,
})
const TYPES = ['CONSULTATION', 'CHECKUP', 'TREATMENT', 'FOLLOW_UP', 'EMERGENCY']
const STATUS_PAST = ['COMPLETED', 'COMPLETED', 'COMPLETED', 'CANCELLED', 'NO_SHOW']
const STATUS_FUTURE = ['SCHEDULED', 'CONFIRMED', 'SCHEDULED', 'CONFIRMED']
const COMPLAINTS = [
  'Toothache, lower left',
  'Routine cleaning',
  'Sensitivity to cold',
  'Crown fitting',
  'Braces adjustment',
  'Gum bleeding',
  'Root canal follow-up',
  'Wisdom tooth pain',
]

export const appointments = Array.from({ length: 36 }, (_, i) => {
  const offset = i < 10 ? 0 : i < 22 ? ((i - 10) % 6) + 1 : -(((i - 22) % 12) + 1)
  const p = patients[i % patients.length]
  const d = doctors[i % doctors.length]
  const hour = 9 + (i % 8)
  const future = offset >= 0
  return {
    id: `a-${i + 1}`,
    appointmentNo: `APT-${String(2001 + i)}`,
    scheduledDate: iso(offset),
    scheduledTime: `${String(hour).padStart(2, '0')}:${i % 2 ? '30' : '00'}`,
    duration: 30 + (i % 3) * 15,
    chairNumber: (i % 4) + 1,
    appointmentType: TYPES[i % TYPES.length],
    status: future ? STATUS_FUTURE[i % STATUS_FUTURE.length] : STATUS_PAST[i % STATUS_PAST.length],
    priority: i % 9 === 0 ? 'URGENT' : 'NORMAL',
    chiefComplaint: COMPLAINTS[i % COMPLAINTS.length],
    checkedInAt: null,
    checkedOutAt: null,
    waitTime: null,
    patient: slim(p),
    doctor: {
      id: d.id,
      firstName: d.firstName,
      lastName: d.lastName,
      specialization: d.specialization,
    },
    patientId: p.id,
    doctorId: d.id,
  }
})

export const procedures = [
  {
    id: 'pr-1',
    code: 'D0120',
    name: 'Periodic Oral Evaluation',
    category: 'DIAGNOSTIC',
    basePrice: 500,
  },
  {
    id: 'pr-2',
    code: 'D1110',
    name: 'Scaling & Polishing',
    category: 'PREVENTIVE',
    basePrice: 1200,
  },
  {
    id: 'pr-3',
    code: 'D2391',
    name: 'Composite Filling',
    category: 'RESTORATIVE',
    basePrice: 1800,
  },
  {
    id: 'pr-4',
    code: 'D3310',
    name: 'Root Canal Treatment',
    category: 'ENDODONTIC',
    basePrice: 6500,
  },
  {
    id: 'pr-5',
    code: 'D2740',
    name: 'Porcelain Crown',
    category: 'PROSTHODONTIC',
    basePrice: 9000,
  },
  {
    id: 'pr-6',
    code: 'D7140',
    name: 'Tooth Extraction',
    category: 'ORAL_SURGERY',
    basePrice: 1500,
  },
  {
    id: 'pr-7',
    code: 'D8080',
    name: 'Orthodontic Treatment (Braces)',
    category: 'ORTHODONTIC',
    basePrice: 35000,
  },
]
const TSTATUS = ['COMPLETED', 'COMPLETED', 'IN_PROGRESS', 'PLANNED']
export const treatments = Array.from({ length: 20 }, (_, i) => {
  const p = patients[(i * 3) % patients.length]
  const d = doctors[i % doctors.length]
  const pr = procedures[i % procedures.length]
  return {
    id: `t-${i + 1}`,
    treatmentNo: `TRT-${String(3001 + i)}`,
    chiefComplaint: COMPLAINTS[i % COMPLAINTS.length],
    diagnosis: ['Dental caries', 'Gingivitis', 'Pulpitis', 'Malocclusion'][i % 4],
    toothNumbers: String(11 + (i % 28)),
    status: TSTATUS[i % TSTATUS.length],
    cost: pr.basePrice,
    followUpRequired: i % 4 === 0,
    followUpDate: i % 4 === 0 ? iso(7) : null,
    createdAt: iso(-(i * 4 + 1)),
    patient: {
      id: p.id,
      patientId: p.patientId,
      firstName: p.firstName,
      lastName: p.lastName,
      phone: p.phone,
    },
    doctor: {
      id: d.id,
      firstName: d.firstName,
      lastName: d.lastName,
      specialization: d.specialization,
    },
    procedure: { id: pr.id, code: pr.code, name: pr.name, category: pr.category },
    appointment: {
      id: `a-${i + 1}`,
      appointmentNo: `APT-${2001 + i}`,
      scheduledDate: iso(-(i * 4 + 1)),
    },
  }
})

const ISTATUS = ['PAID', 'PAID', 'PARTIAL', 'PENDING', 'PAID', 'OVERDUE']
export const invoices = Array.from({ length: 22 }, (_, i) => {
  const p = patients[(i * 2) % patients.length]
  const total = [1500, 3200, 6500, 9000, 1200, 4800][i % 6]
  const status = ISTATUS[i % ISTATUS.length]
  const paid = status === 'PAID' ? total : status === 'PARTIAL' ? Math.round(total / 2) : 0
  return {
    id: `i-${i + 1}`,
    invoiceNo: `INV-${String(5001 + i)}`,
    createdAt: iso(-(i * 3 + 1)),
    dueDate: iso(-(i * 3) + 14),
    subtotal: total,
    discountAmount: 0,
    totalAmount: total,
    paidAmount: paid,
    balanceAmount: total - paid,
    status,
    patient: slim(p),
    _count: { payments: paid ? 1 : 0, items: 1 + (i % 3) },
  }
})

export const inventory = [
  ['Composite Resin A2', 'CONSUMABLE', 'Restorative', 48, 20, 'tube', 850],
  ['Lidocaine 2% Cartridge', 'MEDICATION', 'Anaesthetics', 12, 40, 'box', 620],
  ['Nitrile Gloves (M)', 'CONSUMABLE', 'PPE', 8, 25, 'box', 410],
  ['Dental Burs Set', 'INSTRUMENT', 'Instruments', 30, 10, 'set', 1200],
  ['Gutta Percha Points', 'CONSUMABLE', 'Endodontics', 64, 30, 'pack', 340],
  ['Face Masks (3-ply)', 'CONSUMABLE', 'PPE', 0, 20, 'box', 180],
  ['Impression Material', 'CONSUMABLE', 'Prosthodontics', 22, 15, 'kg', 980],
  ['Orthodontic Brackets', 'CONSUMABLE', 'Orthodontics', 150, 60, 'pack', 2200],
  ['Sterilization Pouches', 'CONSUMABLE', 'Sterilization', 14, 30, 'box', 260],
  ['Amoxicillin 500mg', 'MEDICATION', 'Pharmacy', 90, 50, 'strip', 95],
  ['Dental Floss', 'CONSUMABLE', 'Retail', 120, 40, 'pcs', 60],
  ['Curing Light Tips', 'EQUIPMENT', 'Equipment', 5, 3, 'pcs', 3400],
].map(([name, itemType, categoryName, currentStock, minimumStock, unit, price], i) => ({
  id: `inv-${i + 1}`,
  sku: `SKU-${String(100 + i)}`,
  name: name as string,
  description: `${name} for clinical use`,
  itemType: itemType as string,
  categoryName: categoryName as string,
  supplierName: ['DentSupply India', 'MediPro Traders', 'OrthoWorld'][i % 3],
  currentStock: currentStock as number,
  minimumStock: minimumStock as number,
  reorderLevel: (minimumStock as number) + 5,
  unit: unit as string,
  purchasePrice: price as number,
  sellingPrice: Math.round((price as number) * 1.3),
  stockStatus: ((currentStock as number) === 0
    ? 'out_of_stock'
    : (currentStock as number) < (minimumStock as number)
      ? 'low_stock'
      : 'sufficient') as string,
  isActive: true,
}))

export const notifications = [
  {
    id: 'n-1',
    type: 'APPOINTMENT',
    title: 'New appointment booked',
    message: 'Aarav Sharma booked for tomorrow 10:00',
    isRead: false,
    createdAt: iso(-0.05),
    link: '/appointments',
  },
  {
    id: 'n-2',
    type: 'INVENTORY',
    title: 'Low stock alert',
    message: 'Lidocaine 2% Cartridge is below minimum stock',
    isRead: false,
    createdAt: iso(-0.3),
    link: '/inventory',
  },
  {
    id: 'n-3',
    type: 'BILLING',
    title: 'Payment received',
    message: '₹3,200 received for INV-5002',
    isRead: true,
    createdAt: iso(-1),
    link: '/billing',
  },
]

export const dayKey = ymd
export const isoOffset = iso
export { slim }
