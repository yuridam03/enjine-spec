import { render } from '@testing-library/react'
import { describe, it, expect } from 'vitest'
import { BadgeCheckIcon } from './BadgeCheckIcon'

describe('BadgeCheckIcon', () => {
  it('renders an SVG element', () => {
    const { container } = render(<BadgeCheckIcon color="#5a8abb" />)
    const svg = container.querySelector('svg')
    expect(svg).toBeTruthy()
  })

  it('renders with default size 14', () => {
    const { container } = render(<BadgeCheckIcon color="#5a8abb" />)
    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('width')).toBe('14')
    expect(svg?.getAttribute('height')).toBe('14')
  })

  it('renders with custom size', () => {
    const { container } = render(<BadgeCheckIcon color="#5a8abb" size={20} />)
    const svg = container.querySelector('svg')
    expect(svg?.getAttribute('width')).toBe('20')
    expect(svg?.getAttribute('height')).toBe('20')
  })

  it('renders checkmark path when not expired', () => {
    const { container } = render(<BadgeCheckIcon color="#5a8abb" />)
    const paths = container.querySelectorAll('path')
    expect(paths).toHaveLength(1)
    // Checkmark path has strokeLinejoin="round"
    expect(paths[0].getAttribute('stroke-linejoin')).toBe('round')
  })

  it('renders exclamation path when expired', () => {
    const { container } = render(<BadgeCheckIcon color="#a0a0a0" expired />)
    const paths = container.querySelectorAll('path')
    expect(paths).toHaveLength(1)
    // Exclamation path does NOT have strokeLinejoin
    expect(paths[0].getAttribute('stroke-linejoin')).toBeNull()
  })

  it('applies the given color to circle and path', () => {
    const color = '#c05050'
    const { container } = render(<BadgeCheckIcon color={color} />)
    const circle = container.querySelector('circle')
    const path = container.querySelector('path')
    expect(circle?.getAttribute('fill')).toBe(color)
    expect(path?.getAttribute('stroke')).toBe(color)
  })
})
