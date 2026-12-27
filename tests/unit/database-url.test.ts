import { describe, it, expect } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pgPoolConfig } from '@/lib/database-url'

describe('pgPoolConfig', () => {
  it('parses a plain URL with defaults', () => {
    expect(pgPoolConfig('postgresql://dental:secret@postgres:5432/dental_erp')).toEqual({
      user: 'dental',
      password: 'secret',
      database: 'dental_erp',
      host: 'postgres',
      port: 5432,
      max: 10,
      connectionTimeoutMillis: 10_000,
    })
  })

  it('maps connection_limit and pool_timeout', () => {
    const config = pgPoolConfig('postgresql://u:p@h:5432/db?connection_limit=7&pool_timeout=20')
    expect(config.max).toBe(7)
    expect(config.connectionTimeoutMillis).toBe(20_000)
  })

  it('decodes percent-encoded credentials and database name', () => {
    const config = pgPoolConfig('postgresql://us%40er:p%2Fa%3Ass%23@h:5433/my%2Ddb')
    expect(config).toMatchObject({
      user: 'us@er',
      password: 'p/a:ss#',
      database: 'my-db',
      port: 5433,
    })
  })

  it('accepts bracketed IPv6 hosts and postgres:// URLs', () => {
    expect(pgPoolConfig('postgresql://u:p@[::1]/db').host).toBe('::1')
    expect(pgPoolConfig('postgres://u:p@h/db').host).toBe('h')
  })

  it('does not encrypt without sslmode or sslcert', () => {
    expect(pgPoolConfig('postgresql://u:p@h/db').ssl).toBeUndefined()
    expect(pgPoolConfig('postgresql://u:p@h/db?sslmode=disable').ssl).toBeUndefined()
  })

  it('sslmode=verify-full verifies the certificate; require does not', () => {
    expect(pgPoolConfig('postgresql://u:p@h/db?sslmode=verify-full').ssl).toEqual({
      rejectUnauthorized: true,
    })
    expect(pgPoolConfig('postgresql://u:p@h/db?sslmode=require').ssl).toEqual({
      rejectUnauthorized: false,
    })
  })

  it('reads the CA file from sslcert', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pgurl-'))
    const ca = join(dir, 'ca.pem')
    writeFileSync(ca, 'CERT')
    const config = pgPoolConfig(`postgresql://u:p@h/db?sslcert=${encodeURIComponent(ca)}`)
    expect(config.ssl).toMatchObject({ rejectUnauthorized: true })
    expect(String((config.ssl as { ca: Buffer }).ca)).toBe('CERT')
  })

  it.each([
    ['not a url', /not a valid URL/],
    ['mysql://u:p@h/db', /must be a postgresql:\/\/ URL/],
    ['postgresql://u:p@h/db?connection_limit=0', /connection_limit/],
    ['postgresql://u:p@h/db?connection_limit=2.5', /connection_limit/],
    ['postgresql://u:p@h/db?pool_timeout=soon', /pool_timeout/],
    ['postgresql://u:p@h/db?sslmode=yes', /sslmode/],
  ])('rejects %s', (url, message) => {
    expect(() => pgPoolConfig(url)).toThrow(message)
  })
})
