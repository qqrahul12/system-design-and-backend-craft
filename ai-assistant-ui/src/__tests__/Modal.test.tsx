import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Modal } from '@/components/ui/Modal'

afterEach(cleanup)

describe('Modal', () => {
  it('is a labelled modal dialog that takes focus, closes on Escape and returns focus', () => {
    const opener = document.body.appendChild(document.createElement('button'))
    opener.focus()
    const onClose = vi.fn()
    const { unmount } = render(
      <Modal label="Split bill" onClose={onClose}>
        <button>First</button>
        <button>Last</button>
      </Modal>
    )
    const dialog = screen.getByRole('dialog', { name: 'Split bill' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(dialog)

    screen.getByText('Last').focus()
    fireEvent.keyDown(screen.getByText('Last'), { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByText('First'))

    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
    unmount()
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })
})
