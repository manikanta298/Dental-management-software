'use client'

import { useState, useEffect, Suspense } from 'react'
import { signIn } from '@/lib/auth-client'
import { useTranslations } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

type LoginFormData = z.infer<typeof loginSchema>

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { toast } = useToast()
  const t = useTranslations('auth.login')
  const tCommon = useTranslations('common')
  const [isLoading, setIsLoading] = useState(false)
  const [isDemoLoading, setIsDemoLoading] = useState(false)
  const [isDemoEnabled, setIsDemoEnabled] = useState(false)

  useEffect(() => {
    fetch('/api/auth/demo-login', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((result) => setIsDemoEnabled(result?.enabled === true))
      .catch(() => setIsDemoEnabled(false))
  }, [])
  const callbackUrl = searchParams.get('callbackUrl') || '/dashboard'

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  })

  const onDemoLogin = async () => {
    setIsDemoLoading(true)
    try {
      const response = await fetch('/api/auth/demo-login', {
        method: 'POST',
        credentials: 'same-origin',
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.error || 'Demo login is unavailable')
      router.push('/dashboard')
      router.refresh()
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Demo login unavailable',
        description: error instanceof Error ? error.message : 'Please try again later.',
      })
    } finally {
      setIsDemoLoading(false)
    }
  }

  const onSubmit = async (data: LoginFormData) => {
    setIsLoading(true)

    try {
      const { error } = await signIn.email({
        email: data.email,
        password: data.password,
      })

      if (error) {
        toast({
          variant: 'destructive',
          title: t('loginFailed'),
          description: t('invalidCredentials'),
        })
      } else {
        router.push(callbackUrl)
        router.refresh()
      }
    } catch {
      toast({
        variant: 'destructive',
        title: t('errorTitle'),
        description: tCommon('states.error'),
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Card className="shadow-lg">
      <CardHeader className="space-y-1 text-center">
        <div className="flex justify-center mb-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground text-xl font-bold">
            D
          </div>
        </div>
        <CardTitle className="text-2xl font-bold">{t('heading')}</CardTitle>
        <CardDescription>{t('subheading')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">{t('email')}</Label>
            <Input
              id="email"
              type="email"
              placeholder={t('emailPlaceholder')}
              {...register('email')}
              disabled={isLoading || isDemoLoading}
            />
            {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">{t('password')}</Label>
              <a href="/forgot-password" className="text-sm text-primary hover:underline">
                {t('forgotPassword')}
              </a>
            </div>
            <Input
              id="password"
              type="password"
              placeholder={t('passwordPlaceholder')}
              {...register('password')}
              disabled={isLoading}
            />
            {errors.password && (
              <p className="text-sm text-destructive">{errors.password.message}</p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={isLoading || isDemoLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('submit')}
          </Button>
        </form>

        {isDemoEnabled && (
          <div className="mt-4 space-y-2">
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <div className="h-px flex-1 bg-border" />
              <span>OR</span>
              <div className="h-px flex-1 bg-border" />
            </div>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={onDemoLogin}
              disabled={isLoading || isDemoLoading}
            >
              {isDemoLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isDemoLoading ? 'Opening demo clinic…' : 'Explore Demo Clinic'}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Read-only access with sample clinic data. Changes are disabled.
            </p>
          </div>
        )}

        <div className="mt-6 border-t pt-4 text-center text-sm text-muted-foreground">
          Administrator sign-in and read-only demo access. Public registration is disabled.
        </div>

      </CardContent>
    </Card>
  )
}

export default function LoginPage() {
  const t = useTranslations('auth.login')
  return (
    <Suspense
      fallback={
        <Card className="shadow-lg">
          <CardHeader className="space-y-1 text-center">
            <div className="flex justify-center mb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground text-xl font-bold">
                D
              </div>
            </div>
            <CardTitle className="text-2xl font-bold">{t('heading')}</CardTitle>
            <CardDescription>{t('loading')}</CardDescription>
          </CardHeader>
        </Card>
      }
    >
      <LoginForm />
    </Suspense>
  )
}
