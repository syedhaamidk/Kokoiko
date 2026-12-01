import { NextRequest, NextResponse } from 'next/server'
import { randomBytes, createHash } from 'crypto'
import { adminDb, userFromBearer } from '@/lib/auth'

const MAX_TOKENS = 5

/** POST /api/token  (Bearer = signed-in session)  -> { token } shown once. Only the hash is stored.
 *  Each user keeps at most 5 tokens: creating a new one revokes the oldest, so nobody gets locked out. */
export async function POST(req: NextRequest) {
  const uid = await userFromBearer(req.headers.get('authorization'))
  if (!uid) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })
  const sb = adminDb()
  const { data: existing, error: listErr } = await sb.from('api_tokens').select('id').eq('user_id', uid).order('created_at', { ascending: true })
  if (listErr) return NextResponse.json({ error: 'Could not create token' }, { status: 500 })
  const revoke = (existing ?? []).slice(0, Math.max(0, (existing ?? []).length - (MAX_TOKENS - 1))).map(r => r.id)
  if (revoke.length) {
    const { error } = await sb.from('api_tokens').delete().in('id', revoke)
    if (error) return NextResponse.json({ error: 'Could not create token' }, { status: 500 })
  }
  const token = 'kk_' + randomBytes(32).toString('base64url')
  const { error } = await sb.from('api_tokens').insert({ user_id: uid, token_hash: createHash('sha256').update(token).digest('hex') })
  if (error) return NextResponse.json({ error: 'Could not create token' }, { status: 500 })
  return NextResponse.json({ token })
}
