HP        <div className="rounded-lg border border-green-200 bg-green-50 p-4">
          <p className="text-sm text-green-700">再審査へ提出しました。</p>
        </div>
      )}

      {project.status === 'rejected' && project.rejectionReason && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm font-medium text-red-700">差し戻し理由:</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-red-700">{project.rejectionReason}</p>
        </div>
      )}

      {project.status === 'under_review' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm text-amber-700">
            現在審査中です。運営による確認後、公開または差し戻しされます。
          </p>
        </div>
      )}

      <ProjectCaseDetailSection
        model={{
          title: project.title,
          description: project.description,
          companyName: company?.name ?? null,
          companyLogoUrl: company?.logoUrl ?? null,
          createdAt: project.createdAt,
          recruitmentDeadline: project.recruitmentDeadline,
          requiredJobCategories: project.requiredJobCategories,
          requiredHeadcount: project.requiredHeadcount,
          location: project.location,
          startDate: project.startDate,
          endDate: project.endDate,
          buildingType: project.buildingType,
          constructionScopeNewOrRenovation: project.constructionScopeNewOrRenovation,
          constructionScopePrivateOrPublic: project.constructionScopePrivateOrPublic,
          paymentSchedule: project.paymentSchedule,
          compensation: project.compensation,
          requiredQualifications: project.requiredQualifications,
          requiredExperienceYears: project.requiredExperienceYears,
          attachments: project.attachments,
          jobCategoriesAsBadges: false,
          updatedAt: project.updatedAt,
        }}
      />

      {company && <CompanyProfile company={company} />}

      <div className="space-y-3 pt-2">
        {project.status === 'draft' && (
          <>
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              disabled={isLoading}
              className="w-full rounded-lg bg-brand-primary px-4 py-3 text-base font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
            >
              編集
            </button>
            <button
              type="button"
              onClick={() => handleAction('submit')}
              disabled={isLoading}
              className="w-full rounded-lg border border-brand-primary px-4 py-3 text-base font-medium text-brand-primary hover:bg-brand-primary-light disabled:opacity-50"
            >
              {isLoading ? '処理中...' : '審査に提出'}
            </button>
            <button
              type="button"
              onClick={() => handleAction('delete')}
              disabled={isLoading}
              className="w-full rounded-lg border border-red-300 px-4 py-3 text-base font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              削除
            </button>
          </>
        )}

        {project.status === 'rejected' && (
          <>
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              disabled={isLoading}
              className="w-full rounded-lg bg-brand-primary px-4 py-3 text-base font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
            >
              再編集
            </button>
            <button
              type="button"
              onClick={() => handleAction('delete')}
              disabled={isLoading}
              className="w-full rounded-lg border border-red-300 px-4 py-3 text-base font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              削除
            </button>
          </>
        )}

        {project.status === 'published' && (
          <>
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              disabled={isLoading}
              className="w-full rounded-lg border border-brand-primary px-4 py-3 text-base font-medium text-brand-primary hover:bg-brand-primary-light disabled:opacity-50"
            >
              編集して再審査へ
            </button>
            <button
              type="button"
              onClick={() => router.push(`/projects/${project.id}/applications`)}
              className="w-full rounded-lg bg-brand-primary px-4 py-3 text-base font-medium text-white hover:bg-brand-primary-hover"
            >
              応募管理
            </button>
            <button
              type="button"
              onClick={() => void toggleListingPause()}
              disabled={isLoading}
              className="w-full rounded-lg border border-amber-300 px-4 py-3 text-base font-medium text-amber-900 hover:bg-amber-50 disabled:opacity-50"
            >
              {project.listingPaused ? '募集を再開する' : '一時停止'}
            </button>
            <button
              type="button"
              onClick={() => handleAction('close')}
              disabled={isLoading}
              className="w-full rounded-lg border border-stone-300 px-4 py-3 text-base font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              {isLoading ? '処理中...' : '締切にする'}
            </button>
            <button
              type="button"
              onClick={() => handleAction('delete')}
              disabled={isLoading}
              className="w-full rounded-lg border border-red-300 px-4 py-3 text-base font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              削除
            </button>
          </>
        )}
      </div>

      <div className="pt-2">
        <button
          type="button"
          onClick={() => router.push('/projects')}
          className="text-sm text-brand-primary hover:text-brand-primary"
        >
          ← 自社案件一覧に戻る
        </button>
      </div>
    </div>
  )
}
