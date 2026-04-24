CREATE OR REPLACE FUNCTION public.parse_job_posting_salary_amount(token text)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN token IS NULL OR btrim(token) = '' THEN NULL
    WHEN regexp_replace(token, '\s+', '', 'g') ~ '^[0-9]+(?:\.[0-9]+)?万$' THEN
      round(
        replace(
          replace(regexp_replace(token, '\s+', '', 'g'), '万', ''),
          ',',
          ''
        )::numeric * 10000
      )::integer
    WHEN regexp_replace(token, '[^0-9.]', '', 'g') = '' THEN NULL
    ELSE round(regexp_replace(token, '[^0-9.]', '', 'g')::numeric)::integer
  END
$$;

CREATE OR REPLACE FUNCTION public.parse_legacy_job_posting_salary(input text)
RETURNS TABLE (salary_type text, salary_min_amount integer, salary_max_amount integer)
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  normalized text;
  prefix_match text[];
  amount_match text[];
BEGIN
  normalized := coalesce(input, '');
  normalized := translate(normalized, '０１２３４５６７８９，、　', '0123456789,, ');
  normalized := regexp_replace(normalized, '\s+', '', 'g');

  IF normalized = '' THEN
    RETURN;
  END IF;

  IF normalized ~ '^(出来高)' THEN
    salary_type := 'piecework';
    salary_min_amount := NULL;
    salary_max_amount := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  IF normalized ~ '^(応相談|要相談)' OR normalized ~ '面談時に説明' THEN
    salary_type := 'negotiable';
    salary_min_amount := NULL;
    salary_max_amount := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  prefix_match := regexp_match(normalized, '^(時給|日給|週給|月給|月収|年収)(.*)$');
  IF prefix_match IS NULL THEN
    RETURN;
  END IF;

  salary_type := CASE prefix_match[1]
    WHEN '時給' THEN 'hourly'
    WHEN '日給' THEN 'daily'
    WHEN '週給' THEN 'weekly'
    WHEN '月給' THEN 'monthly'
    WHEN '月収' THEN 'monthly'
    WHEN '年収' THEN 'annual'
    ELSE NULL
  END;

  normalized := prefix_match[2];

  amount_match := regexp_match(
    normalized,
    '^([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?(?:万)?)(?:円)?[〜~～\-−ー]+([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?(?:万)?)(?:円)?$'
  );
  IF amount_match IS NOT NULL THEN
    salary_min_amount := public.parse_job_posting_salary_amount(amount_match[1]);
    salary_max_amount := public.parse_job_posting_salary_amount(amount_match[2]);
    RETURN NEXT;
    RETURN;
  END IF;

  amount_match := regexp_match(
    normalized,
    '^([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?(?:万)?)(?:円)?(?:[〜~～\-−ー]+|以上)$'
  );
  IF amount_match IS NOT NULL THEN
    salary_min_amount := public.parse_job_posting_salary_amount(amount_match[1]);
    salary_max_amount := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  amount_match := regexp_match(
    normalized,
    '^([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?(?:万)?)(?:円)?$'
  );
  IF amount_match IS NOT NULL THEN
    salary_min_amount := public.parse_job_posting_salary_amount(amount_match[1]);
    salary_max_amount := NULL;
    RETURN NEXT;
    RETURN;
  END IF;

  RETURN;
END;
$$;

WITH parsed AS (
  SELECT
    job_postings.id,
    parsed_salary.salary_type,
    parsed_salary.salary_min_amount,
    parsed_salary.salary_max_amount
  FROM job_postings
  CROSS JOIN LATERAL public.parse_legacy_job_posting_salary(job_postings.salary) AS parsed_salary
  WHERE job_postings.salary_type IS NULL
)
UPDATE job_postings
SET
  salary_type = parsed.salary_type,
  salary_min_amount = parsed.salary_min_amount,
  salary_max_amount = parsed.salary_max_amount
FROM parsed
WHERE job_postings.id = parsed.id;

DROP FUNCTION public.parse_legacy_job_posting_salary(text);
DROP FUNCTION public.parse_job_posting_salary_amount(text);
