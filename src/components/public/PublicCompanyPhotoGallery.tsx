import Image from 'next/image'

interface PublicCompanyPhotoGalleryProps {
  companyName: string
  photoUrls: string[]
}

export function PublicCompanyPhotoGallery({
  companyName,
  photoUrls,
}: PublicCompanyPhotoGalleryProps) {
  const validPhotoUrls = photoUrls
    .filter((url): url is string => typeof url === 'string')
    .map((url) => url.trim())
    .filter(Boolean)

  if (validPhotoUrls.length === 0) return null

  return (
    <section className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
      <div>
        <h2 className="text-lg font-semibold text-stone-900">施工実績</h2>
        <p className="mt-1 text-sm text-stone-500">{companyName} の施工実績</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {validPhotoUrls.map((photoUrl, index) => (
          <div
            key={`${photoUrl}-${index}`}
            className={`relative overflow-hidden rounded-xl bg-stone-100 ${
              index === 0 && validPhotoUrls.length >= 3 ? 'sm:col-span-2' : ''
            }`}
          >
            <div className={`relative ${index === 0 && validPhotoUrls.length >= 3 ? 'aspect-[16/9]' : 'aspect-[4/3]'}`}>
              <Image
                src={photoUrl}
                alt={`${companyName} の施工実績画像 ${index + 1}`}
                fill
                className="object-cover"
                sizes={index === 0 && validPhotoUrls.length >= 3 ? '(max-width: 640px) 100vw, 768px' : '(max-width: 640px) 100vw, 50vw'}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
