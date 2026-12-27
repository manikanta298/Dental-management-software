'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatTime } from '@/lib/appointment-utils'

interface TodayAppointment {
  id: string
  scheduledTime: string
  appointmentType: string
  status: string
  patient: { firstName: string; lastName: string }
  doctor: { firstName: string; lastName: string } | null
}

const TYPES = ['CONSULTATION', 'PROCEDURE', 'FOLLOW_UP', 'EMERGENCY', 'CHECK_UP']

/** Today as the person at the desk sees it: the server's clock may be in UTC. */
function localToday(): string {
  const now = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

/** The day's appointments, with how many there are of each type. */
export function TodayAppointments() {
  const t = useTranslations('dashboard')
  const tType = useTranslations('appointments.type')
  const tStatus = useTranslations('appointments.status')
  const [appointments, setAppointments] = useState<TodayAppointment[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    fetch(`/api/appointments?date=${localToday()}&limit=200`)
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const data = await res.json()
        setAppointments(Array.isArray(data.appointments) ? data.appointments : [])
      })
      .catch(() => setFailed(true))
  }, [])

  const expected = (appointments ?? []).filter(
    (a) => !['CANCELLED', 'RESCHEDULED'].includes(a.status)
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('todayList')}</CardTitle>
        <CardDescription>{t('todayListDesc')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {failed ? (
          <p className="py-4 text-center text-red-600">{t('genericError')}</p>
        ) : appointments === null ? (
          <div className="h-16 animate-pulse rounded bg-muted" />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {TYPES.map((type) => (
                <Badge key={type} variant="outline">
                  {tType(type)}: {expected.filter((a) => a.appointmentType === type).length}
                </Badge>
              ))}
            </div>
            {expected.length === 0 ? (
              <p className="py-4 text-center text-muted-foreground">{t('noToday')}</p>
            ) : (
              <div className="max-h-80 divide-y overflow-y-auto">
                {expected.map((a) => (
                  <Link
                    key={a.id}
                    href={`/appointments/${a.id}`}
                    className="flex items-center gap-3 py-2 text-sm hover:bg-muted/50"
                  >
                    <span className="w-20 shrink-0 font-medium">{formatTime(a.scheduledTime)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {a.patient.firstName} {a.patient.lastName}
                      </span>
                      {a.doctor && (
                        <span className="block truncate text-xs text-muted-foreground">
                          {a.doctor.firstName} {a.doctor.lastName}
                        </span>
                      )}
                    </span>
                    <Badge variant="secondary">
                      {tType.has(a.appointmentType) ? tType(a.appointmentType) : a.appointmentType}
                    </Badge>
                    <span className="hidden text-xs text-muted-foreground sm:inline">
                      {tStatus.has(a.status) ? tStatus(a.status) : a.status}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
