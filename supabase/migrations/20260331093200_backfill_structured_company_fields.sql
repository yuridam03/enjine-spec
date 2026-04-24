WITH normalized AS (
  SELECT
    id,
    CASE
      WHEN address ~ '〒?[[:space:]]*[0-9]{3}-?[0-9]{4}' THEN
        (regexp_match(address, '([0-9]{3})-?([0-9]{4})'))[1] || '-' ||
        (regexp_match(address, '([0-9]{3})-?([0-9]{4})'))[2]
      ELSE NULL
    END AS parsed_postal_code,
    CASE
      WHEN NULLIF(btrim(prefecture), '') IS NOT NULL THEN NULLIF(btrim(prefecture), '')
      WHEN regexp_replace(address, '^〒?[[:space:]]*[0-9]{3}-?[0-9]{4}[[:space:]]*', '') ~
        '^(北海道|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|埼玉県|千葉県|東京都|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|愛知県|三重県|滋賀県|京都府|大阪府|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県)'
      THEN (
        regexp_match(
          regexp_replace(address, '^〒?[[:space:]]*[0-9]{3}-?[0-9]{4}[[:space:]]*', ''),
          '^(北海道|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|埼玉県|千葉県|東京都|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|愛知県|三重県|滋賀県|京都府|大阪府|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県)'
        )
      )[1]
      ELSE NULL
    END AS parsed_prefecture,
    NULLIF(
      btrim(
        regexp_replace(
          regexp_replace(address, '^〒?[[:space:]]*[0-9]{3}-?[0-9]{4}[[:space:]]*', ''),
          '^(北海道|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|埼玉県|千葉県|東京都|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|愛知県|三重県|滋賀県|京都府|大阪府|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県)',
          ''
        )
      ),
      ''
    ) AS parsed_street_address,
    CASE
      WHEN contact_info ~ '電話:[[:space:]]*([^/]+)' THEN
        NULLIF(btrim((regexp_match(contact_info, '電話:[[:space:]]*([^/]+)'))[1]), '')
      WHEN contact_info ~ '([+]?[0-9][0-9()[:space:]-]{8,}[0-9])' THEN
        NULLIF(btrim((regexp_match(contact_info, '([+]?[0-9][0-9()[:space:]-]{8,}[0-9])'))[1]), '')
      ELSE NULL
    END AS parsed_contact_phone,
    CASE
      WHEN contact_info ~* 'メール:[[:space:]]*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,})' THEN
        lower((regexp_match(contact_info, 'メール:[[:space:]]*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,})'))[1])
      WHEN contact_info ~* '([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,})' THEN
        lower((regexp_match(contact_info, '([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,})'))[1])
      ELSE NULL
    END AS parsed_contact_email,
    CASE
      WHEN contact_info ~ '担当:[[:space:]]*([^/]+)' THEN
        NULLIF(btrim((regexp_match(contact_info, '担当:[[:space:]]*([^/]+)'))[1]), '')
      ELSE NULL
    END AS parsed_contact_person
  FROM companies
)
UPDATE companies AS c
SET
  postal_code = COALESCE(c.postal_code, n.parsed_postal_code),
  prefecture = COALESCE(c.prefecture, n.parsed_prefecture),
  street_address = COALESCE(c.street_address, n.parsed_street_address),
  contact_phone = COALESCE(c.contact_phone, n.parsed_contact_phone),
  contact_email = COALESCE(c.contact_email, n.parsed_contact_email),
  contact_person = COALESCE(c.contact_person, n.parsed_contact_person)
FROM normalized AS n
WHERE c.id = n.id;
