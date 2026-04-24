export function buildOptionComparison({ missingCurrentRowCount, skippedMissingNameCount, placeholderOnlyCount }) {
  return [
    {
      option: 'do_nothing',
      summary: 'current row 不在 1985件を未整理のまま残す',
      pros: [
        '追加 import や schema 変更が不要',
        '現行 importer 挙動を変えずに済む',
      ],
      cons: [
        'coverage 指標上、欠落と意図的スキップの区別が曖昧なまま残る',
        `placeholder current ${placeholderOnlyCount} 件の扱いも決まらない`,
      ],
      recommended: false,
    },
    {
      option: 're_import',
      summary: 'missing_name row まで placeholder company として resurrect する',
      pros: [
        'current row 不在件数は見かけ上減る',
      ],
      cons: [
        `${skippedMissingNameCount} 件すべてが missing_name のため、有意味な company row は増えない`,
        '住所未設定 / 担当のみの placeholder が大量発生してノイズになる',
        '現在のスキップ理由と整合しない',
      ],
      recommended: false,
    },
    {
      option: 'exclude',
      summary: 'missing_name / source_blank row は import・coverage 対象外として扱う',
      pros: [
        'importer の current skip ルールと整合する',
        'coverage 指標からノイズを除ける',
        '実データのない row を resurrect しなくてよい',
      ],
      cons: [
        '除外基準を artifact と運用ルールで明示する必要がある',
        `placeholder current ${placeholderOnlyCount} 件は別途 cleanup 判断が必要`,
      ],
      recommended: true,
    },
  ]
}

export function analyzeMissingCurrentRowDisposition({
  triageSummary,
  skippedCompanyReasons,
  placeholderOnlySample,
}) {
  const counts = triageSummary?.counts ?? {}
  const missingCurrentRowCount = counts.missing_current_row ?? 0
  const placeholderOnlyCount = counts.placeholder_only_current ?? 0
  const skippedMissingNameCount = skippedCompanyReasons?.missing_name ?? 0

  const recommendation = {
    decision: 'exclude_from_coverage_and_keep_import_skip',
    rationale: [
      `${missingCurrentRowCount} 件は current row 不在だが、legacy importer の skip 理由は ${skippedMissingNameCount} 件すべて missing_name`,
      'source も blank で、structured / fallback を復元する材料がない',
      're-import しても住所未設定・担当のみの placeholder company を量産するだけで business value がない',
    ],
    followUps: [
      'coverage / audit 指標では source_blank_missing_current_row を import gap ではなく excluded backlog として扱う',
      'placeholder current 2件は別 task で cleanup or archive を判断する',
      'importer の missing_name skip ルールは維持する',
    ],
  }

  return {
    summary: {
      missingCurrentRowCount,
      skippedMissingNameCount,
      placeholderOnlyCount,
      reviewRequiredCurrentCount: counts.review_required_current ?? 0,
      sourceBlankCount: counts.source_blank ?? 0,
    },
    optionComparison: buildOptionComparison({
      missingCurrentRowCount,
      skippedMissingNameCount,
      placeholderOnlyCount,
    }),
    recommendation,
    placeholderOnlySample: placeholderOnlySample ?? [],
  }
}
