import { describe, expect, it, vi } from 'vitest'
import '@/apps/web/src/patch-react'
import React from 'react'
import { render } from '@testing-library/react'

// Library code reaches React through the CommonJS export object (`React.useEffect`
// or a live binding to it), which is what the production bundle does; read it
// that way here too.
describe('effect guard', () => {
  it('drops a non-function effect result instead of crashing on unmount', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    function Bad() {
      React.useEffect(() => Promise.resolve(1) as never, [])
      return <p>hi</p>
    }
    const view = render(<Bad />)
    expect(() => view.unmount()).not.toThrow()
    expect(warn).toHaveBeenCalledWith(
      'An effect returned a non-function (ignored):',
      expect.any(String)
    )
    warn.mockRestore()
  })

  it('still runs real cleanup functions, for every effect hook', () => {
    const cleaned: string[] = []
    function Good() {
      React.useEffect(() => () => void cleaned.push('effect'), [])
      React.useLayoutEffect(() => () => void cleaned.push('layout'), [])
      return null
    }
    render(<Good />).unmount()
    expect(cleaned.sort()).toEqual(['effect', 'layout'])
  })
})
