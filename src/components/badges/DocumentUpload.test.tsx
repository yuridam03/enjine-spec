import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import { DocumentUpload } from './DocumentUpload'

describe('DocumentUpload', () => {
  const defaultProps = {
    maxFiles: 5,
    acceptedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
    instructions: 'テスト用の案内文です',
    files: [] as File[],
    onFilesChange: vi.fn(),
  }

  it('renders drop area with instructions', () => {
    render(<DocumentUpload {...defaultProps} />)
    expect(screen.getByText('テスト用の案内文です')).toBeTruthy()
    expect(screen.getByText(/ファイルをドラッグ&ドロップ/)).toBeTruthy()
  })

  it('renders file input with correct accept attribute', () => {
    const { container } = render(<DocumentUpload {...defaultProps} />)
    const input = container.querySelector('input[type="file"]')
    expect(input).toBeTruthy()
    expect(input?.getAttribute('accept')).toBe('image/jpeg,image/png,application/pdf')
  })

  it('renders selected files with name and size', () => {
    const files = [
      new File(['test content'], 'document.pdf', { type: 'application/pdf' }),
      new File(['image data'], 'photo.jpg', { type: 'image/jpeg' }),
    ]
    render(<DocumentUpload {...defaultProps} files={files} />)
    expect(screen.getByText('document.pdf')).toBeTruthy()
    expect(screen.getByText('photo.jpg')).toBeTruthy()
  })

  it('calls onFilesChange when files are selected via input', () => {
    const onFilesChange = vi.fn()
    const { container } = render(
      <DocumentUpload {...defaultProps} onFilesChange={onFilesChange} />
    )
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(['test'], 'test.pdf', { type: 'application/pdf' })
    fireEvent.change(input, { target: { files: [file] } })
    expect(onFilesChange).toHaveBeenCalledTimes(1)
    const calledFiles = onFilesChange.mock.calls[0][0]
    expect(calledFiles).toHaveLength(1)
    expect(calledFiles[0].name).toBe('test.pdf')
  })

  it('calls onFilesChange with existing + new files on add', () => {
    const existingFile = new File(['existing'], 'existing.pdf', { type: 'application/pdf' })
    const onFilesChange = vi.fn()
    const { container } = render(
      <DocumentUpload {...defaultProps} files={[existingFile]} onFilesChange={onFilesChange} />
    )
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const newFile = new File(['new'], 'new.pdf', { type: 'application/pdf' })
    fireEvent.change(input, { target: { files: [newFile] } })
    expect(onFilesChange).toHaveBeenCalledTimes(1)
    const calledFiles = onFilesChange.mock.calls[0][0]
    expect(calledFiles).toHaveLength(2)
  })

  it('renders delete button for each file', () => {
    const files = [
      new File(['test'], 'doc1.pdf', { type: 'application/pdf' }),
      new File(['test'], 'doc2.pdf', { type: 'application/pdf' }),
    ]
    render(<DocumentUpload {...defaultProps} files={files} />)
    const deleteButtons = screen.getAllByRole('button', { name: /削除/ })
    expect(deleteButtons).toHaveLength(2)
  })

  it('removes file when delete button is clicked', () => {
    const files = [
      new File(['test1'], 'doc1.pdf', { type: 'application/pdf' }),
      new File(['test2'], 'doc2.pdf', { type: 'application/pdf' }),
    ]
    const onFilesChange = vi.fn()
    render(<DocumentUpload {...defaultProps} files={files} onFilesChange={onFilesChange} />)
    const deleteButtons = screen.getAllByRole('button', { name: /削除/ })
    fireEvent.click(deleteButtons[0])
    expect(onFilesChange).toHaveBeenCalledTimes(1)
    const calledFiles = onFilesChange.mock.calls[0][0]
    expect(calledFiles).toHaveLength(1)
    expect(calledFiles[0].name).toBe('doc2.pdf')
  })

  it('shows error for file exceeding 8MB', () => {
    const onFilesChange = vi.fn()
    const { container } = render(
      <DocumentUpload {...defaultProps} onFilesChange={onFilesChange} />
    )
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const largeFile = new File([new ArrayBuffer(9 * 1024 * 1024)], 'large.pdf', {
      type: 'application/pdf',
    })
    fireEvent.change(input, { target: { files: [largeFile] } })
    expect(screen.getByText(/8MB/)).toBeTruthy()
    expect(onFilesChange).not.toHaveBeenCalled()
  })

  it('shows error for invalid file type', () => {
    const onFilesChange = vi.fn()
    const { container } = render(
      <DocumentUpload {...defaultProps} onFilesChange={onFilesChange} />
    )
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const invalidFile = new File(['test'], 'script.exe', { type: 'application/x-msdownload' })
    fireEvent.change(input, { target: { files: [invalidFile] } })
    expect(screen.getByText(/対応していない/)).toBeTruthy()
    expect(onFilesChange).not.toHaveBeenCalled()
  })

  it('shows error when exceeding max file count', () => {
    const files = [
      new File(['1'], '1.pdf', { type: 'application/pdf' }),
      new File(['2'], '2.pdf', { type: 'application/pdf' }),
    ]
    const onFilesChange = vi.fn()
    const { container } = render(
      <DocumentUpload {...defaultProps} maxFiles={2} files={files} onFilesChange={onFilesChange} />
    )
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const newFile = new File(['3'], '3.pdf', { type: 'application/pdf' })
    fireEvent.change(input, { target: { files: [newFile] } })
    expect(screen.getByText(/最大2ファイル/)).toBeTruthy()
    expect(onFilesChange).not.toHaveBeenCalled()
  })

  it('disables input when disabled prop is true', () => {
    const { container } = render(<DocumentUpload {...defaultProps} disabled />)
    const input = container.querySelector('input[type="file"]')
    expect(input?.hasAttribute('disabled')).toBe(true)
  })

  it('shows file count indicator', () => {
    const files = [
      new File(['1'], '1.pdf', { type: 'application/pdf' }),
      new File(['2'], '2.pdf', { type: 'application/pdf' }),
    ]
    render(<DocumentUpload {...defaultProps} maxFiles={5} files={files} />)
    expect(screen.getByText('2 / 5 ファイル')).toBeTruthy()
  })
})
