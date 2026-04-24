import AuthFlowLogoutButton from '@/components/auth/AuthFlowLogoutButton'

export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 p-4">
      <div className="w-full max-w-[480px] rounded-lg bg-white p-8 shadow-md">
        <div className="mb-6 text-center">
          <h1 className="font-serif text-2xl font-bold text-stone-900">建設円陣</h1>
        </div>
        <AuthFlowLogoutButton className="mb-6" />
        {children}
      </div>
    </div>
  )
}
