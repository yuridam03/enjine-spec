export default function JobPostingsLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      {children}
    </div>
  )
}
