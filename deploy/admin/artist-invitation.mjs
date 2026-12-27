// Administrative provisioning for a verified Google identity. The token goes
// only to the delivery caller. Never log the URL, credentials or Google ID.
import { createHash } from 'node:crypto'
export function verifiedArtist(db, issuer, subject, name) {
  if (issuer !== 'https://accounts.google.com' || !/^\d{10,30}$/.test(subject))
    throw Error('Expected verified Google identity')
  const owner = createHash('sha256')
    .update(JSON.stringify([issuer, subject]))
    .digest('hex')
  const artist = db
    .prepare(
      "SELECT a.id,a.name FROM artist_accounts x JOIN artists a ON a.id=x.artist_id WHERE x.owner=? AND a.status='active' AND a.name=?",
    )
    .get(owner, name)
  if (!artist) throw Error('No matching active artist')
  return { ...artist, owner }
}
