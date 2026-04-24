'use client'

import { useState, useCallback } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { ApplicationStatusBadge } from './ApplicationStatusBadge'
import {
  type ApplicationCompanyContactDisclosure,
  type ApplicationDetail as ApplicationDetailType,
} from '@/lib/applications/helpers'
import { hasAnyStructuredContact } from '@/lib/companies/contact-address'

interface ApplicationDetailProps {
  application: ApplicationDetailType
}

export function ApplicationDetail({ application }: ApplicationDetailProps) {
  const router = useRouter()
  const [status, setStatus] = useState(application.status)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [chatRoomId, setChatRoomId] = useState(application.chatRoomId)
  const [contactInfo, setContactInfo] = useState<{
    postingCompany: ApplicationCompanyContactDisclosure | null
    applicantCompany: ApplicationCompanyContactDisclosure | null
  } | null>(
    status === 'approved'
      ? {
          postingCompany: application.postingCompany,
          applicantCompany: application.applicantCompany,
        }
      : null
  )

  const handleApprove = useCallback(async () => {
    if (!confirm('この応募を承認しますか？マッチングが成立します。')) return

    setIsLoading(true)
    setError(null)

    try {
      const res = await fetch(`/api/applications/${application.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      if (!res.ok) {
        const data = await res.json()
        setError(data.error || 'エラーが発生しました')
        return
      }

      const data = await res.json()
      setStatus('approved')
      setChatRoomId(data.chatRoom?.id ?? null)
      setContactInfo(data.contactInfo ?? null)
    } catch {
      setError('通信エラーが発生しました')
    } finally {
      setIsLoading(false)
    }
  }, [application.id])

  const handleReject = useCallback(async () => {
    if (!confirm('この応募を見送りますか？')) return

    setIsLoading(true)
    setError(null)

    try {
      const res = await fetch(`/api/applications/${application.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })

      if (!res.ok) {
        const data = await res.json()
        setError(data.error || 'エラーが発生しました')
        return
      }

      setStatus('rejected')
    } catch {
      setError('通信エラーが発生しました')
    } finally {
      setIsLoading(false)
    }
  }, [application.id])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <h1 className="font-serif text-xl font-bold text-stone-900">応募詳細</h1>
        <ApplicationStatusBadge status={status} />
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Match established banner */}
      {status === 'approved' && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 space-y-3">
          <p className="text-sm font-semibold text-green-800">
            マッチングが成立しました
          </p>

          {/* Contact info disclosure */}
          {contactInfo && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-green-700">連絡先情報</p>
              {contactInfo.postingCompany && (
                <DisclosureCompanyCard company={contactInfo.postingCompany} />
              )}
              {contactInfo.applicantCompany && (
                <DisclosureCompanyCard company={contactInfo.applicantCompany} />
              )}
            </div>
          )}

          {chatRoomId && (
            <button
              type="button"
              onClick={() => router.push(`/chat/${chatRoomId}`)}
              className="w-full rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
            >
              メッセージを送る →
            </button>
          )}
        </div>
      )}

      {/* Rejected banner */}
      {status === 'rejected' && (
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-4">
          <p className="text-sm text-stone-600">この応募は見送り済みです</p>
        </div>
      )}

      {/* Project info */}
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-stone-900">案件情報</h2>
        <div className="rounded-lg border border-stone-200 p-4 space-y-2">
          <p className="font-medium text-stone-900">{application.project.title}</p>
          <p className="text-sm text-stone-600">{application.project.description}</p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <span className="text-stone-500">場所: </span>
              <span className="text-stone-900">{application.project.location}</span>
            </div>
            <div>
              <span className="text-stone-500">報酬: </span>
              <span className="text-stone-900">{application.project.compensation}</span>
            </div>
            <div className="col-span-2">
              <span className="text-stone-500">期間: </span>
              <span className="text-stone-900">
                {application.project.startDate} 〜 {application.project.endDate}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Applicant company profile */}
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-stone-900">応募企業</h2>
        <div className="rounded-lg border border-stone-200 p-4 space-y-3">
          <div className="flex items-center gap-2">
            {application.applicantCompany.logoUrl && (
              <Image
                src={application.applicantCompany.logoUrl}
                alt={application.applicantCompany.name}
                width={40}
                height={40}
                className="h-10 w-10 rounded-full object-cover"
                unoptimized
              />
            )}
            <div>
              <p className="font-medium text-stone-900">
                {application.applicantCompany.name}
              </p>
              <p className="text-sm text-stone-500">
                {application.applicantCompany.address}
              </p>
            </div>
          </div>

          {application.applicantCompany.specialties && (
            <div>
              <p className="text-xs font-medium text-stone-500">得意分野</p>
              <p className="text-sm text-stone-900">
                {application.applicantCompany.specialties}
              </p>
            </div>
          )}

          {application.applicantCompany.strengths && (
            <div>
              <p className="text-xs font-medium text-stone-500">強み</p>
              <p className="text-sm text-stone-900">
                {application.applicantCompany.strengths}
              </p>
            </div>
          )}

          {/* Badges */}
          <div className="flex flex-wrap gap-1.5">
            {application.applicantCompany.identityVerificationStatus === 'verified' && (
              <span className="inline-flex items-center rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-700 border border-green-200">
                本人確認済
              </span>
            )}
            {application.applicantCompany.antiSocialCheckStatus === 'verified' && (
              <span className="inline-flex items-center rounded-full bg-green-50 px-2 py-0.5 text-xs text-green-700 border border-green-200">
                NO反社
              </span>
            )}
            {application.applicantCompany.referralBadge && (
              <span className="inline-flex items-center rounded-full bg-yellow-50 px-2 py-0.5 text-xs text-yellow-700 border border-yellow-200">
                紹介: {application.applicantCompany.referralBadge}
              </span>
            )}
            {application.applicantCompany.averageRating > 0 && (
              <span className="inline-flex items-center rounded-full bg-orange-50 px-2 py-0.5 text-xs text-orange-700 border border-orange-200">
                評価 {application.applicantCompany.averageRating.toFixed(1)}
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Assigned users with construction records */}
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-stone-900">対応ユーザー</h2>
        {application.assignedUsers.length === 0 ? (
          <p className="text-sm text-stone-500">対応ユーザーが指定されていません</p>
        ) : (
          <div className="space-y-3">
            {application.assignedUsers.map((user) => (
              <div
                key={user.id}
                className="rounded-lg border border-stone-200 p-4 space-y-2"
              >
                <div className="flex items-center gap-2">
                  {user.avatarUrl && (
                    <Image
                      src={user.avatarUrl}
                      alt={user.displayName}
                      width={32}
                      height={32}
                      className="h-8 w-8 rounded-full object-cover"
                      unoptimized
                    />
                  )}
                  <div>
                    <p className="font-medium text-stone-900">{user.displayName}</p>
                    {user.jobCategory && (
                      <p className="text-sm text-stone-500">{user.jobCategory}</p>
                    )}
                  </div>
                </div>

                {user.qualifications.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-stone-500">資格</p>
                    <div className="flex flex-wrap gap-1 mt-0.5">
                      {user.qualifications.map((q) => (
                        <span
                          key={q}
                          className="inline-flex items-center rounded-full bg-brand-primary-light px-2 py-0.5 text-xs text-brand-primary"
                        >
                          {q}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {user.constructionRecords.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-stone-500">施工実績</p>
                    <div className="mt-1 space-y-1">
                      {user.constructionRecords.map((record) => (
                        <div
                          key={record.id}
                          className="rounded-md bg-stone-50 p-2 text-sm"
                        >
                          <p className="text-stone-900">{record.content}</p>
                          <p className="text-xs text-stone-500">
                            {record.count}件 / 経験{record.yearsOfExperience}年
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Action buttons (pending only) */}
      {status === 'pending' && (
        <div className="space-y-3 pt-2">
          <button
            type="button"
            onClick={handleApprove}
            disabled={isLoading}
            className="w-full rounded-lg bg-brand-primary px-4 py-3 text-base font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
          >
            {isLoading ? '処理中...' : '承認する'}
          </button>
          <button
            type="button"
            onClick={handleReject}
            disabled={isLoading}
            className="w-full rounded-lg border border-stone-300 px-4 py-3 text-base font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            見送る
          </button>
        </div>
      )}

      {/* Back links */}
      <div className="flex gap-4 pt-2">
        <button
          type="button"
          onClick={() =>
            router.push(`/projects/${application.projectId}/applications`)
          }
          className="text-sm text-brand-primary hover:text-brand-primary"
        >
          ← 応募一覧に戻る
        </button>
      </div>
    </div>
  )
}

function DisclosureCompanyCard({
  company,
}: {
  company: ApplicationCompanyContactDisclosure
}) {
  const hasStructured = hasAnyStructuredContact(company)

  return (
    <div className="rounded-md border border-green-100 bg-white p-3">
      <p className="text-sm font-medium text-stone-900">{company.name}</p>
      {hasStructured ? (
        <dl className="mt-2 space-y-1 text-sm">
          <DisclosureInfoItem label="電話番号" value={company.contactPhone} />
          <DisclosureInfoItem label="メールアドレス" value={company.contactEmail} />
          <DisclosureInfoItem label="担当者" value={company.contactPerson} />
          <DisclosureInfoItem label="備考" value={company.contactNotes} />
        </dl>
      ) : (
        <p className="mt-1 text-sm text-stone-600">
          {company.contactInfo || '連絡先未登録'}
        </p>
      )}
    </div>
  )
}

function DisclosureInfoItem({
  label,
  value,
}: {
  label: string
  value: string | null
}) {
  if (!value) return null

  return (
    <div className="flex gap-2">
      <dt className="min-w-24 text-stone-500">{label}</dt>
      <dd className="text-stone-800">{value}</dd>
    </div>
  )
}
