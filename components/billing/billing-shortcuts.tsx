'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useClinicFormatters } from '@/components/i18n/clinic-locale-provider'

interface RecentPatient {
  id: string
  patientId: string
  firstName: string
  lastName: string
  phone: string
}
interface TreatmentPackage {
  id: string
  name: string
  price: number | string
  sittings: number
}

/** Billing overview: the newest patients and the clinic's packages, each one tap from an invoice. */
export function BillingShortcuts() {
  const t = useTranslations('billing.dashboard')
  const { formatCurrency } = useClinicFormatters()
  const [patients, setPatients] = useState<RecentPatient[]>([])
  const [packages, setPackages] = useState<TreatmentPackage[]>([])

  useEffect(() => {
    const load = (url: string) => fetch(url).then((res) => (res.ok ? res.json() : null))
    load('/api/patients?limit=8')
      .then((data) => setPatients(Array.isArray(data?.patients) ? data.patients : []))
      .catch((error) => console.error('Error fetching recent patients:', error))
    load('/api/packages')
      .then((data) => setPackages(Array.isArray(data?.packages) ? data.packages : []))
      .catch((error) => console.error('Error fetching packages:', error))
  }, [])

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{t('recentPatients')}</CardTitle>
          <CardDescription>{t('recentPatientsDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {patients.length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">{t('noPatients')}</p>
          )}
          {patients.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-4 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {p.firstName} {p.lastName}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {p.patientId} • {p.phone}
                </p>
              </div>
              <Link href={`/billing/invoices/new?patientId=${p.id}`}>
                <Button variant="outline" size="sm">
                  {t('bill')}
                </Button>
              </Link>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('packages')}</CardTitle>
          <CardDescription>{t('packagesDesc')}</CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {packages.length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">{t('noPackages')}</p>
          )}
          {packages.slice(0, 8).map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-4 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{p.name}</p>
                <p className="text-xs text-muted-foreground">
                  {t('sittingsCount', { count: p.sittings })} • {formatCurrency(Number(p.price))}
                </p>
              </div>
              <Link href={`/billing/invoices/new?packageId=${p.id}`}>
                <Button variant="outline" size="sm">
                  {t('bill')}
                </Button>
              </Link>
            </div>
          ))}
          <Link href="/billing/packages" className="block pt-4">
            <Button variant="outline" className="w-full">
              {t('managePackages')}
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
