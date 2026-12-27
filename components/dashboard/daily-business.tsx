'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useClinicFormatters } from '@/components/i18n/clinic-locale-provider'

interface Daily {
  date: string
  collected: number
  refunded: number
  byMethod: Array<{ method: string; amount: number }>
  bills: number
  billed: number
  newPatients: number
  visits: number
  visitsCompleted: number
}

/** One day's business: money collected, bills made and patients seen. */
export function DailyBusiness() {
  const t = useTranslations('dashboard')
  const tMethods = useTranslations('billing.paymentMethods')
  const { formatCurrency } = useClinicFormatters()
  const [date, setDate] = useState('')
  const [daily, setDaily] = useState<Daily | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let current = true
    fetch(`/api/dashboard/daily${date ? `?date=${date}` : ''}`)
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (!current) return
        setDaily(typeof data?.collected === 'number' ? data : null)
        setFailed(false)
      })
      .catch(() => current && setFailed(true))
    return () => {
      current = false
    }
  }, [date])

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <CardTitle>{t('dailyBusiness')}</CardTitle>
          <CardDescription>{t('dailyBusinessDesc')}</CardDescription>
        </div>
        <Input
          type="date"
          aria-label={t('chooseDay')}
          className="w-full sm:w-44"
          value={date || daily?.date || ''}
          onChange={(e) => setDate(e.target.value)}
        />
      </CardHeader>
      <CardContent>
        {failed ? (
          <p className="py-4 text-center text-red-600">{t('genericError')}</p>
        ) : !daily ? (
          <div className="h-16 animate-pulse rounded bg-muted" />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div>
                <p className="text-sm text-muted-foreground">{t('collected')}</p>
                <p className="text-2xl font-bold text-green-600">
                  {formatCurrency(daily.collected)}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">
                  {t('billsMade', { count: daily.bills })}
                </p>
                <p className="text-2xl font-bold">{formatCurrency(daily.billed)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t('patientsSeen')}</p>
                <p className="text-2xl font-bold">
                  {t('seenOfBooked', { seen: daily.visitsCompleted, booked: daily.visits })}
                </p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">{t('newPatients')}</p>
                <p className="text-2xl font-bold">{daily.newPatients}</p>
              </div>
            </div>
            {(daily.byMethod.length > 0 || daily.refunded > 0) && (
              <div className="flex flex-wrap gap-x-6 gap-y-1 border-t pt-3 text-sm">
                {daily.byMethod.map((m) => (
                  <span key={m.method}>
                    <span className="text-muted-foreground">
                      {tMethods.has(m.method) ? tMethods(m.method) : m.method}:
                    </span>{' '}
                    {formatCurrency(m.amount)}
                  </span>
                ))}
                {daily.refunded > 0 && (
                  <span className="text-red-600">
                    {t('refunded', { amount: formatCurrency(daily.refunded) })}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
