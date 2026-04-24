import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import RegisterLayout from './layout'

vi.mock('@/components/auth/AuthFlowLogoutButton', () => ({
  default: () => <div>auth-flow-logout-button</div>,
}))

describe('RegisterLayout', () => {
  it('renders the shared logout entrypoint above the registration flow', () => {
    render(
      <RegisterLayout>
        <div>register-content</div>
      </RegisterLayout>,
    )

    expect(screen.getByText('建設円陣')).toBeInTheDocument()
    expect(screen.getByText('auth-flow-logout-button')).toBeInTheDocument()
    expect(screen.getByText('register-content')).toBeInTheDocument()
  })
})

