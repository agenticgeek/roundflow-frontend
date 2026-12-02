import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen } from '@testing-library/react'
import type { FloModeInfo } from '@/api/flo.api'
import { Composer } from '@/components/flo/Composer'
import { ModeSwitch } from '@/components/flo/ModeSwitch'
import { floContent } from '@/content/flo'
import { renderWithProviders } from '@/test/render'

const { examples, maxLength } = floContent.composer
const question = 'Compare my technicians for October'
const noop = { streaming: false, disabled: false, onSend: vi.fn(), onStop: vi.fn() }

let reducedMotion: boolean
beforeEach(() => {
  reducedMotion = true
  window.matchMedia = ((query: string) => ({ matches: reducedMotion, media: query })) as unknown as typeof window.matchMedia
})

describe('Composer', () => {
  it('cycles the example questions while the box is empty, and stops once something is typed', () => {
    reducedMotion = false
    vi.useFakeTimers()
    try {
      renderWithProviders(<Composer {...noop} />)
      expect(screen.getByText(examples[0]!)).toBeInTheDocument()
      act(() => void vi.advanceTimersByTime(3200))
      expect(screen.getByText(examples[1]!)).toBeInTheDocument()
      act(() => void vi.advanceTimersByTime(3200 * (examples.length - 1)))
      expect(screen.getByText(examples[0]!)).toBeInTheDocument()

      fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hi' } })
      act(() => void vi.advanceTimersByTime(3200))
      for (const example of examples) expect(screen.queryByText(example)).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it.each([
    [false, 'top-full'],
    [true, 'bottom-full'],
  ])('sends a suggestion picked while typing and empties the box (compact: %s)', async (compact, side) => {
    const onSend = vi.fn()
    const { user } = renderWithProviders(<Composer {...noop} onSend={onSend} suggestions={[question]} compact={compact} />)
    await user.type(screen.getByRole('textbox'), 'tech comp')
    expect(screen.getByRole('list')).toHaveClass(side)
    await user.click(screen.getByRole('button', { name: question }))
    expect(onSend).toHaveBeenCalledExactlyOnceWith(question)
    expect(screen.getByRole('textbox')).toHaveValue('')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('counts characters near the limit, and in red at the limit', () => {
    renderWithProviders(<Composer {...noop} />)
    const box = screen.getByRole('textbox')
    const counter = (length: number) => {
      fireEvent.change(box, { target: { value: 'x'.repeat(length) } })
      return screen.queryByText((text) => text.includes(String(length)) && text.includes(String(maxLength)))
    }
    expect(counter(Math.floor(maxLength * 0.8))).not.toBeInTheDocument()
    expect(counter(maxLength - 1)).toHaveClass('text-muted-strong')
    expect(counter(maxLength)).toHaveClass('text-danger')
  })

  it('scrolls inside the box once the question is taller than six lines, and accepts a callback ref', () => {
    const height = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(500)
    const inputRef = vi.fn()
    renderWithProviders(<Composer {...noop} inputRef={inputRef} />)
    const box = screen.getByRole('textbox')
    expect(inputRef).toHaveBeenCalledWith(box)
    expect(box).toHaveStyle({ height: '168px', overflowY: 'auto' })
    height.mockRestore()
  })
})

describe('ModeSwitch', () => {
  it('uses the server’s description for a style the app has no helper text for', () => {
    const modes = [{ key: 'DEEPEST', label: 'Deepest', description: 'Takes its time' }] as unknown as FloModeInfo[]
    renderWithProviders(<ModeSwitch modes={modes} value={modes[0]!.key} disabled={false} onChange={vi.fn()} />)
    expect(screen.getByRole('radio', { name: /Deepest/ })).toHaveAccessibleDescription('Takes its time')
  })
})
