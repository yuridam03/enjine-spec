/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useState, type AnchorHTMLAttributes } from 'react'

import AdminProjectProxyCreatePageClient from './AdminProjectProxyCreatePageClient'

let projectFormInstance = 0

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('./AdminCompanyTargetSelector', () => ({
  AdminCompanyTargetSelector: ({
    onSelect,
  }: {
    onSelect: (company: {
      id: string
      name: string
      address: string
      status: string
    }) => void
  }) => (
    <div>
      <button
        type="button"
        onClick={() =>
          onSelect({
            id: 'cmp_AAAAAAAAAAAAAAAAAAAAAA',
            name: 'Company A',
            address: 'Address A',
            status: 'active',
            logoUrl: null,
          })
        }
      >
        select-company-a
      </button>
      <button
        type="button"
        onClick={() =>
          onSelect({
            id: 'cmp_BBBBBBBBBBBBBBBBBBBBBB',
            name: 'Company B',
            address: 'Address B',
            status: 'active',
            logoUrl: null,
          })
        }
      >
        select-company-b
      </button>
    </div>
  ),
}))

vi.mock('@/components/projects/ProjectForm', () => ({
  ProjectForm: ({
    adminProxyConfig,
  }: {
    adminProxyConfig: { companyId: string; companyName: string }
  }) => {
    const [instanceId] = useState(() => {
      projectFormInstance += 1
      return projectFormInstance
    })

    return (
      <div data-testid="project-form" data-instance-id={String(instanceId)}>
        {adminProxyConfig.companyName}
      </div>
    )
  },
}))

describe('AdminProjectProxyCreatePageClient', () => {
  beforeEach(() => {
    projectFormInstance = 0
  })

  it('remounts ProjectForm when the selected company changes', () => {
    render(<AdminProjectProxyCreatePageClient />)

    fireEvent.click(screen.getByRole('button', { name: 'select-company-a' }))

    expect(screen.getByTestId('project-form')).toHaveTextContent('Company A')
    expect(screen.getByTestId('project-form')).toHaveAttribute('data-instance-id', '1')

    fireEvent.click(screen.getByRole('button', { name: 'select-company-b' }))

    expect(screen.getByTestId('project-form')).toHaveTextContent('Company B')
    expect(screen.getByTestId('project-form')).toHaveAttribute('data-instance-id', '2')
  })
})
