'use client'
import { useEffect, useState } from 'react'
import css from './artist-showcase.module.css'

const languages = ['ru', 'he', 'ar', 'en']
/**
 * @returns {{status:string,rows:Array<{slug:string,artist:string}>}}
 */
export function useProfiles(l, visible) {
  const [data, set] = useState({ l: -1, rows: [], status: 'loading' })
  useEffect(() => {
    if (!visible) {
      set({ l: -1, rows: [], status: 'loading' })
      return
    }
    const controller = new AbortController()
    let timer,
      tries = 0
    async function load() {
      try {
        const res = await fetch(
          '/api/catalog?profiles=1&lang=' + languages[l],
          { cache: 'no-store', signal: controller.signal },
        )
        if (!res.ok) throw Error()
        const rows = await res.json()
        if (controller.signal.aborted) return
        set({ l, status: 'ready', rows })
        if (rows.some((x) => x.pending) && tries++ < 15)
          timer = setTimeout(load, 3000)
      } catch {
        if (!controller.signal.aborted) set({ l, status: 'error', rows: [] })
      }
    }
    load()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [l, visible])
  return data?.l === l ? data : { rows: [], status: 'loading' }
}
export function ArtistShowcase({ profile: p, name, slug, l, demo, status, t }) {
  const [index, select] = useState(null)
  const works = p?.portfolio || []
  const link = '/artists/' + encodeURIComponent(slug) + '/?lang=' + languages[l]
  const portfolio = t('Портфолио|תיק עבודות|معرض الأعمال|Portfolio')
  return (
    <section className={css.showcase}>
      <div className={css.intro}>
        {p?.photos.map((src) => (
          <a key={src} href={src} target="_blank" rel="noopener">
            <img src={src} alt={name} />
          </a>
        ))}
        <div>
          <small>{t('Об авторе|על האמן|عن الفنان|About the artist')}</small>
          <h2 dir="auto">{name}</h2>
          {!!p?.details.length && <p>{p.details.join(' · ')}</p>}
          {p?.bio && <p dir="auto">{p.bio}</p>}
          {!p &&
            !demo &&
            (status === 'loading' ? (
              <span>…</span>
            ) : (
              <a href={link}>
                {t('Открыть профиль|לפרופיל|فتح الملف|Open profile')}
              </a>
            ))}
          {p && (
            <div className={css.links}>
              <a href={'/?contactArtist=' + encodeURIComponent(slug)}>
                {t(
                  'Написать художнику|כתבו לאמן|راسل الفنان|Message the artist',
                )}
              </a>
              <a href="/?contactSite=1">
                {t('Написать в AVIRA|כתבו ל-AVIRA|راسل AVIRA|Message AVIRA')}
              </a>
            </div>
          )}
        </div>
        {p?.video && (
          <div>
            <h3>
              {t(
                'Видео художника|סרטון היכרות|فيديو الفنان|Artist introduction',
              )}
            </h3>
            <video
              key={p.video}
              src={p.video}
              controls
              playsInline
              preload="metadata"
              controlsList="nodownload noremoteplayback"
              disablePictureInPicture
              onContextMenu={(e) => e.preventDefault()}
            />
          </div>
        )}
      </div>
      {p && (
        <>
          <h3>{portfolio}</h3>
          {!works.length ? (
            <p>
              {t(
                'В портфолио пока нет опубликованных работ.|עדיין אין עבודות שפורסמו בתיק העבודות.|لا توجد أعمال منشورة في المعرض بعد.|No portfolio works have been published yet.',
              )}
            </p>
          ) : (
            <>
              {works[index] && (
                <div className={css.focus}>
                  <img src={works[index]} alt={portfolio + ' ' + (index + 1)} />
                  <button onClick={() => select(null)}>
                    {t('Свернуть|צמצום|تصغير|Collapse')}
                  </button>
                </div>
              )}
              <div className={css.thumbs}>
                {works.map((src, i) => (
                  <button
                    key={src}
                    aria-pressed={index === i}
                    onClick={() => select(index === i ? null : i)}
                  >
                    <img
                      loading="lazy"
                      src={src}
                      alt={portfolio + ' ' + (i + 1)}
                    />
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      <h3>
        {t(
          'Работы в каталоге|יצירות בקטלוג|أعمال في الكتالوج|Works in the catalogue',
        )}
      </h3>
    </section>
  )
}
