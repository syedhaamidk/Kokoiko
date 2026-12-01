import { NextRequest, NextResponse, after } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { userFromBearer } from '@/lib/auth'
import { cleanUrl, getCaption, findPlaces, geocode, type Found } from '@/lib/extract'

export const maxDuration = 60
const DAILY_LIMIT = 50
const STALE_MS = 3 * 60_000   // a reel stuck in "processing" this long is assumed dead and may be retried
const db = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
type DB = ReturnType<typeof db>
const fail = (error = 'Something went wrong. Try again.') => NextResponse.json({ error }, { status: 500 })

/** POST /api/ingest  { url | text }  Authorization: Bearer <personal token>   -> 202 while the reel is processed */
export async function POST(req: NextRequest) {
  const uid = await userFromBearer(req.headers.get('authorization'))
  if (!uid) return NextResponse.json({ error: 'Sign in again' }, { status: 401 })
  const sb = db()

  const body = await req.json().catch(() => ({}))
  const url = cleanUrl(String(body.url ?? body.text ?? ''))
  if (!url) return NextResponse.json({ error: 'Send an Instagram reel link' }, { status: 400 })

  // Per-user daily cap to protect LLM + Places costs. Counted from a log the app never deletes from
  // (inbox rows are deleted on Add/Skip, so counting them let users bypass the cap).
  const since = new Date(Date.now() - 864e5).toISOString()
  const { count, error: countErr } = await sb.from('ingest_requests').select('id', { count: 'exact', head: true }).eq('user_id', uid).gte('created_at', since)
  if (countErr) return fail()
  if ((count ?? 0) >= DAILY_LIMIT) return NextResponse.json({ error: 'Daily limit reached' }, { status: 429 })
  if ((await sb.from('ingest_requests').insert({ user_id: uid, url })).error) return fail()

  // Find or create the source. Only the request that creates it (or reclaims a failed/stale one) runs extraction.
  let start = false
  let { data: src, error } = await sb.from('sources').insert({ url }).select('*').single()
  if (!error) start = true
  else if (error.code === '23505') ({ data: src, error } = await sb.from('sources').select('*').eq('url', url).single())
  if (error || !src) return fail()

  // cache hit: another save of this reel already has places
  if (src.status === 'ready' && src.place_ids?.length) {
    const { data: have, error: haveErr } = await sb.from('inbox_items').select('place_id').eq('user_id', uid).eq('source_id', src.id)
    if (haveErr) return fail()
    const already = new Set((have ?? []).map(r => r.place_id))
    const rows = [...new Set<string>(src.place_ids)].filter(pid => !already.has(pid))
      .map(pid => ({ user_id: uid, source_id: src.id, place_id: pid, status: 'ready' }))
    if (rows.length && (await sb.from('inbox_items').insert(rows)).error) return fail()
    return NextResponse.json({ status: 'ready', cached: true })
  }
  // cache hit: this reel was already read and names no place, so don't pay for the LLM again
  if (src.status === 'no_place') {
    const { count: dup } = await sb.from('inbox_items').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('source_id', src.id)
    if (!dup && (await sb.from('inbox_items').insert({ user_id: uid, source_id: src.id, status: 'no_place' })).error) return fail()
    return NextResponse.json({ status: 'no_place', cached: true })
  }

  // processing (maybe for someone else) or failed: give this user one placeholder; settle() fills it in for everyone.
  await sb.from('inbox_items').delete().eq('user_id', uid).eq('source_id', src.id).eq('status', 'failed')
  const { count: waiting } = await sb.from('inbox_items').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('source_id', src.id).eq('status', 'processing')
  if (!waiting && (await sb.from('inbox_items').insert({ user_id: uid, source_id: src.id, status: 'processing' })).error) return fail()

  if (!start) start = await reclaim(sb, src.id)
  if (start) after(() => processReel(sb, src.id, url))
  else {
    // the reel may have finished between our read and our placeholder insert
    const { data: now } = await sb.from('sources').select('status').eq('id', src.id).single()
    if (now && now.status !== 'processing') after(() => settle(sb, src.id))
  }
  return NextResponse.json({ status: 'processing' }, { status: 202 })
}

/** Atomically take over a failed reel, or one whose worker died. Returns true if this request should run extraction. */
async function reclaim(sb: DB, sourceId: string) {
  const restart = { status: 'processing', started_at: new Date().toISOString() }
  const a = await sb.from('sources').update(restart).eq('id', sourceId).eq('status', 'failed').select('id')
  if (a.data?.length) return true
  const cutoff = new Date(Date.now() - STALE_MS).toISOString()
  const b = await sb.from('sources').update(restart).eq('id', sourceId).eq('status', 'processing').lt('started_at', cutoff).select('id')
  return !!b.data?.length
}

/** Reuse a place we already know (never overwrite a shared row), else create it. */
async function placeId(sb: DB, g: NonNullable<Awaited<ReturnType<typeof geocode>>>, f: Found): Promise<string | null> {
  const find = () => sb.from('places').select('id').eq('google_place_id', g.google_place_id).maybeSingle()
  const { data: known } = await find()
  if (known) return known.id
  const { data, error } = await sb.from('places')
    .insert({ ...g, name_en: f.name_en, name_zh: g.name_zh ?? f.name_zh, category: f.category }).select('id').single()
  if (error?.code === '23505') return (await find()).data?.id ?? null   // someone else inserted it first
  if (error) throw error
  return data.id
}

async function processReel(sb: DB, sourceId: string, url: string) {
  try {
    const caption = await getCaption(url)
    const found = caption ? await findPlaces(caption) : []
    const ids: string[] = []
    for (const f of found) {
      const g = await geocode(f); if (!g) continue
      const id = await placeId(sb, g, f)
      if (id && !ids.includes(id)) ids.push(id)
    }
    const { error } = await sb.from('sources').update({ caption, place_ids: ids, status: ids.length ? 'ready' : 'no_place' }).eq('id', sourceId)
    if (error) throw error
    await settle(sb, sourceId)
  } catch (e) {
    console.error('processReel failed', sourceId, e)
    await sb.from('sources').update({ status: 'failed' }).eq('id', sourceId)
    await sb.from('inbox_items').update({ status: 'failed' }).eq('source_id', sourceId).eq('status', 'processing')
  }
}

/** Turn every waiting placeholder for this reel (from any user) into its result. Safe to run twice: delete returns each row once. */
async function settle(sb: DB, sourceId: string) {
  const { data: src } = await sb.from('sources').select('status,place_ids').eq('id', sourceId).single()
  if (!src || src.status === 'processing') return
  if (src.status === 'ready' && src.place_ids?.length) {
    const { data: waiting } = await sb.from('inbox_items').delete().eq('source_id', sourceId).eq('status', 'processing').select('user_id')
    const users = [...new Set((waiting ?? []).map(r => r.user_id as string))]
    const rows = users.flatMap(user_id => (src.place_ids as string[]).map(place_id => ({ user_id, source_id: sourceId, place_id, status: 'ready' })))
    if (rows.length) await sb.from('inbox_items').insert(rows)
  } else {
    await sb.from('inbox_items').update({ status: src.status === 'failed' ? 'failed' : 'no_place' }).eq('source_id', sourceId).eq('status', 'processing')   // user types the place by hand
  }
}
