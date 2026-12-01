'use client'
import { useEffect, useState } from 'react'

/** Android PWA share target: Instagram > Share > Kokoiko lands here with ?title&text&url. */
export default function Share() {
  const [msg, setMsg] = useState('Saving…')
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const raw = [q.get('url'), q.get('text'), q.get('title')].join(' ')
    const token = localStorage.getItem('kokoiko_token')   // saved when you press "Connect Your Phone" in the Inbox on this device
    if (!token) return setMsg('Open Kokoiko on this phone and press "Connect Your Phone" in the Inbox first.')
    fetch('/api/ingest', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ text: raw }) })
      .then(async r => setMsg(r.ok ? 'Saved. Finding the place…' : (await r.json().catch(() => ({}))).error ?? 'Could not save'))
      .catch(() => setMsg('No connection. Try again.'))
  }, [])
  return <main role="status" aria-live="polite" style={{ padding: 32, font: '700 24px system-ui' }}>{msg}</main>
}
