'use client'
import { useState, useEffect } from 'react'

type PublicWork = {
  id: string
  title: string
  description: string
  artist: string
  slug: string
  resale?: number
  pending?: boolean
  video?: boolean
  videoLocales?: string[]
  subtitles?: Record<string, string>
}
function parse(work: PublicWork) {
  const [size = '', medium = '', amount = ''] = work.description.split(' · ')
  const dims = size.match(
    /^(\d+(?:[.,]\d+)?)\s*[xX×хХчЧ*]\s*(\d+(?:[.,]\d+)?)(?:\s*(?:см|cm))?$/i,
  )
  const cost = /^₪\d+$/.test(amount) ? Number(amount.slice(1)) : null
  return {
    ...work,
    size: dims ? dims[1] + ' × ' + dims[2] : null,
    width: dims ? Number(dims[1].replace(',', '.')) : 0,
    medium: dims ? medium : '',
    cost,
  }
}
export function usePublished(l: number) {
  const [works, set] = useState<ReturnType<typeof parse>[]>([])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>,
      tries = 0
    const controller = new AbortController()
    async function refresh() {
      try {
        const response = await fetch(
          '/api/catalog?lang=' + ['ru', 'he', 'ar', 'en'][l],
          {
            signal: controller.signal,
            cache: 'no-store',
          },
        )
        if (response.ok) {
          const rows = await response.json()
          if (Array.isArray(rows) && !controller.signal.aborted) {
            set(rows.map(parse))
            clearTimeout(timer)
            if (rows.some((r) => r.pending) && tries++ < 20)
              timer = setTimeout(refresh, 3000)
          }
        }
      } catch {}
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      controller.abort()
      clearTimeout(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [l])
  return works
}
export function PublicTile({
  work: x,
  cm,
  t,
}: {
  t: (text: string) => string
  work: ReturnType<typeof parse>
  cm: string
}) {
  return (
    <article id={'painting-' + x.id}>
      <a
        className="tile"
        style={{ display: 'block', color: 'inherit', textDecoration: 'none' }}
        href={'/?painting=' + x.id}
      >
        <img
          src={'/avira-media/' + x.id}
          style={{ objectFit: 'contain' }}
          alt={x.title}
          loading="lazy"
        />
        <strong dir="auto">
          {x.video ? '▶ ' : ''}
          {x.title}
        </strong>
        <span>
          <bdi>
            {x.artist ||
              t('Автор неизвестен|אמן לא ידוע|الفنان غير معروف|Unknown artist')}
          </bdi>
          {x.medium && (
            <>
              {' '}
              · <bdi>{x.medium}</bdi>
            </>
          )}{' '}
          {x.size && (
            <bdi>
              {x.size} {cm}
            </bdi>
          )}
        </span>
        {x.resale ? (
          <small>
            {t(
              'Перепродажа · от владельца|מכירה חוזרת · מהבעלים|إعادة بيع · من المالك|Resale · by owner',
            )}
          </small>
        ) : null}
        {x.cost != null && (
          <div>
            <bdi dir="ltr">₪{x.cost.toLocaleString('en-US')}</bdi>
          </div>
        )}
      </a>
    </article>
  )
}
