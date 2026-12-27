'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ArrowLeft, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useClinicFormatters } from '@/components/i18n/clinic-locale-provider'
import { useSession } from '@/lib/auth-client'

interface TreatmentPackage {
  id: string
  name: string
  description: string | null
  price: number | string
  sittings: number
  taxable: boolean
  isActive: boolean
}

const EMPTY = { id: '', name: '', description: '', price: '', sittings: '1', taxable: true }

export default function PackagesPage() {
  const t = useTranslations('billing.packages')
  const { formatCurrency } = useClinicFormatters()
  const { data: session } = useSession()
  const isAdmin = (session?.user as { role?: string } | undefined)?.role === 'ADMIN'

  const [packages, setPackages] = useState<TreatmentPackage[] | null>(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState<typeof EMPTY | null>(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/packages?all=true')
      if (!res.ok) throw new Error()
      setPackages((await res.json()).packages)
      setError('')
    } catch {
      setError(t('loadError'))
    }
  }, [t])

  useEffect(() => {
    load()
  }, [load])

  const send = async (id: string, body: unknown) => {
    const res = await fetch(id ? `/api/packages/${id}` : '/api/packages', {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data.error || t('saveError'))
    }
    await load()
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form) return
    const price = Number(form.price)
    const sittings = Number(form.sittings)
    if (
      !form.name.trim() ||
      form.price === '' ||
      !(price >= 0) ||
      !Number.isInteger(sittings) ||
      sittings < 1
    ) {
      setFormError(t('invalid'))
      return
    }
    setSaving(true)
    setFormError('')
    try {
      await send(form.id, {
        name: form.name,
        description: form.description || null,
        price,
        sittings,
        taxable: form.taxable,
      })
      setForm(null)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('saveError'))
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (p: TreatmentPackage) => {
    try {
      await send(p.id, { isActive: !p.isActive })
    } catch (err) {
      setError(err instanceof Error ? err.message : t('saveError'))
    }
  }

  const open = (value: typeof EMPTY) => {
    setFormError('')
    setForm(value)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <Link href="/billing">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t('title')}</h1>
            <p className="text-muted-foreground">{t('subtitle')}</p>
          </div>
        </div>
        {isAdmin && (
          <Button onClick={() => open(EMPTY)}>
            <Plus className="h-4 w-4 mr-2" />
            {t('add')}
          </Button>
        )}
      </div>

      {error && <p className="text-red-600">{error}</p>}

      {packages === null ? (
        !error && <p className="text-muted-foreground">{t('loading')}</p>
      ) : packages.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">{t('empty')}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {packages.map((p) => (
            <Card key={p.id}>
              <CardContent className="space-y-3 pt-6">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold">{p.name}</h2>
                  <Badge variant={p.isActive ? 'secondary' : 'outline'}>
                    {p.isActive ? t('active') : t('inactive')}
                  </Badge>
                </div>
                {p.description && <p className="text-sm text-muted-foreground">{p.description}</p>}
                <p className="text-2xl font-bold">{formatCurrency(Number(p.price))}</p>
                <p className="text-sm text-muted-foreground">
                  {t('sittings')}: {p.sittings}
                </p>
                <div className="flex flex-wrap gap-2">
                  {p.isActive && (
                    <Link href={`/billing/invoices/new?packageId=${p.id}`}>
                      <Button size="sm">{t('bill')}</Button>
                    </Link>
                  )}
                  {isAdmin && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          open({
                            id: p.id,
                            name: p.name,
                            description: p.description ?? '',
                            price: String(p.price),
                            sittings: String(p.sittings),
                            taxable: p.taxable,
                          })
                        }
                      >
                        {t('edit')}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => toggle(p)}>
                        {p.isActive ? t('deactivate') : t('activate')}
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={form !== null} onOpenChange={(isOpen) => !isOpen && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form?.id ? t('edit') : t('add')}</DialogTitle>
            <DialogDescription>{t('soldNote')}</DialogDescription>
          </DialogHeader>
          {form && (
            <form onSubmit={save} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="package-name">{t('name')}</Label>
                <Input
                  id="package-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="package-description">{t('description')}</Label>
                <Textarea
                  id="package-description"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={2}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="package-price">{t('price')}</Label>
                  <Input
                    id="package-price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="package-sittings">{t('sittings')}</Label>
                  <Input
                    id="package-sittings"
                    type="number"
                    min="1"
                    step="1"
                    value={form.sittings}
                    onChange={(e) => setForm({ ...form, sittings: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="package-taxable"
                  checked={form.taxable}
                  onCheckedChange={(checked) => setForm({ ...form, taxable: checked === true })}
                />
                <Label htmlFor="package-taxable">{t('taxable')}</Label>
              </div>
              {formError && <p className="text-sm text-red-600">{formError}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setForm(null)}>
                  {t('cancel')}
                </Button>
                <Button type="submit" disabled={saving}>
                  {t('save')}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
