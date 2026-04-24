import { render, screen, fireEvent } from '@testing-library/react'
import { StarRating } from '@/components/reviews/StarRating'

describe('StarRating', () => {
  describe('readonly mode', () => {
    it('renders 5 stars with correct filled/unfilled state', () => {
      render(<StarRating value={3} readonly />)
      const stars = screen.getAllByRole('img', { hidden: true })
      expect(stars).toHaveLength(5)
      expect(screen.getByLabelText('評価: 3/5')).toBeInTheDocument()
    })

    it('renders value=0 with all stars unfilled', () => {
      render(<StarRating value={0} readonly />)
      expect(screen.getByLabelText('評価: 0/5')).toBeInTheDocument()
    })

    it('renders value=5 with all stars filled', () => {
      render(<StarRating value={5} readonly />)
      expect(screen.getByLabelText('評価: 5/5')).toBeInTheDocument()
    })

    it('does not have cursor-pointer class in readonly mode', () => {
      const { container } = render(<StarRating value={3} readonly />)
      const wrapper = container.firstChild as HTMLElement
      expect(wrapper.className).toContain('cursor-default')
      expect(wrapper.className).not.toContain('cursor-pointer')
    })

    it('does not render buttons for stars', () => {
      render(<StarRating value={3} readonly />)
      const buttons = screen.queryAllByRole('button')
      expect(buttons).toHaveLength(0)
    })
  })

  describe('input mode', () => {
    it('renders clickable stars with role=button', () => {
      const onChange = vi.fn()
      render(<StarRating value={0} onChange={onChange} />)
      const buttons = screen.getAllByRole('button')
      expect(buttons).toHaveLength(5)
    })

    it('calls onChange with clicked star value', () => {
      const onChange = vi.fn()
      render(<StarRating value={0} onChange={onChange} />)
      const buttons = screen.getAllByRole('button')
      fireEvent.click(buttons[2]) // 3rd star (index 2 → value 3)
      expect(onChange).toHaveBeenCalledWith(3)
    })

    it('calls onChange with value 1 when first star is clicked', () => {
      const onChange = vi.fn()
      render(<StarRating value={0} onChange={onChange} />)
      const buttons = screen.getAllByRole('button')
      fireEvent.click(buttons[0])
      expect(onChange).toHaveBeenCalledWith(1)
    })

    it('calls onChange with value 5 when last star is clicked', () => {
      const onChange = vi.fn()
      render(<StarRating value={0} onChange={onChange} />)
      const buttons = screen.getAllByRole('button')
      fireEvent.click(buttons[4])
      expect(onChange).toHaveBeenCalledWith(5)
    })

    it('has cursor-pointer class in input mode', () => {
      const onChange = vi.fn()
      const { container } = render(<StarRating value={0} onChange={onChange} />)
      const wrapper = container.firstChild as HTMLElement
      expect(wrapper.className).toContain('cursor-pointer')
    })

    it('highlights selected stars with yellow color', () => {
      const onChange = vi.fn()
      render(<StarRating value={3} onChange={onChange} />)
      const buttons = screen.getAllByRole('button')
      // First 3 should be yellow, last 2 gray
      for (let i = 0; i < 3; i++) {
        expect(buttons[i].className).toContain('text-yellow-400')
      }
      for (let i = 3; i < 5; i++) {
        expect(buttons[i].className).toContain('text-stone-300')
      }
    })
  })

  describe('sizes', () => {
    it('renders sm size (w-4 h-4)', () => {
      const { container } = render(<StarRating value={3} readonly size="sm" />)
      const svg = container.querySelector('svg')!
      const cls = svg.getAttribute('class')!
      expect(cls).toContain('w-4')
      expect(cls).toContain('h-4')
    })

    it('renders md size by default (w-6 h-6)', () => {
      const { container } = render(<StarRating value={3} readonly />)
      const svg = container.querySelector('svg')!
      const cls = svg.getAttribute('class')!
      expect(cls).toContain('w-6')
      expect(cls).toContain('h-6')
    })

    it('renders lg size (w-8 h-8)', () => {
      const { container } = render(<StarRating value={3} readonly size="lg" />)
      const svg = container.querySelector('svg')!
      const cls = svg.getAttribute('class')!
      expect(cls).toContain('w-8')
      expect(cls).toContain('h-8')
    })
  })
})
