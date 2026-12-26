'use client'
import { useState, useEffect } from 'react'

type PublicWork = {
  id: string
  title: string
  description: string
  artist: string
  slug: string
  video?: boolean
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
export function usePublished() {
  const [works, set] = useState<ReturnType<typeof parse>[]>([])
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      try {
        const response = await fetch('/api/catalog', {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (response.ok) {
          const rows = await response.json()
          if (Array.isArray(rows)) set(rows.map(parse))
        }
      } catch {}
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      controller.abort()
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return works
}
export function PublicTile({
  work: x,
  cm,
}: {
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
          <bdi>{x.artist}</bdi>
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
        {x.cost != null && (
          <div>
            <bdi dir="ltr">₪{x.cost.toLocaleString('en-US')}</bdi>
          </div>
        )}
      </a>
    </article>
  )
}
