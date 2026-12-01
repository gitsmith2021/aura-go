// POST /functions/v1/staff-admin   (platform admin only; signed in)
// Merchant staff accounts (phone OTP login, no passwords).
//   add     — creates or reuses the user for a phone and maps them to a brand:
//             outletId = null → merchant_owner (all branches); outletId set → merchant_manager (that branch)
//   remove  — removes one mapping; a user with no mappings left goes back to `customer`
import { z } from 'npm:zod@4.6.7';
import { admin, requireUser } from '../_shared/supabase.ts';
import { fail, ok, preflight } from '../_shared/http.ts';
import { isAdmin, loadActor } from '../_shared/actor.ts';
import { normaliseIndianMobile } from '../_shared/signature.ts';

const input = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    fullName: z.string().trim().min(2).max(80),
    phone: z.string().min(10).max(16),
    brandId: z.uuid(),
    outletId: z.uuid().nullable(),
  }),
  z.object({ action: z.literal('remove'), staffId: z.uuid() }),
]);

Deno.serve(async (req) => {
  const pre = preflight(req); if (pre) return pre;
  if (req.method !== 'POST') return fail(405, 'INVALID_INPUT', 'POST only');
  const user = await requireUser(req);
  if (!user) return fail(401, 'UNAUTHORIZED');
  const actor = await loadActor(user.id);
  if (!actor || !isAdmin(actor)) return fail(403, 'FORBIDDEN');

  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, 'INVALID_INPUT', 'Check the details', parsed.error.issues);
  const body = parsed.data;

  if (body.action === 'add') {
    const phone = normaliseIndianMobile(body.phone);
    if (!phone) return fail(400, 'INVALID_PHONE', 'Enter a valid 10-digit mobile number');
    if (body.outletId) {
      const { data: o } = await admin.from('outlets').select('brand_id').eq('id', body.outletId).maybeSingle();
      if (!o || o.brand_id !== body.brandId) return fail(400, 'INVALID_OUTLETS', 'Branch does not belong to this restaurant');
    }

    let { data: profile } = await admin.from('profiles').select('id, role, full_name').eq('phone', phone).maybeSingle();
    if (profile && ['rider', 'admin'].includes(profile.role)) {
      return fail(409, 'ROLE_CONFLICT', `This number is already used by a ${profile.role} account`);
    }
    if (!profile) {
      const { data: created, error } = await admin.auth.admin.createUser({
        phone, phone_confirm: true, user_metadata: { full_name: body.fullName },
      });
      if (error || !created.user) return fail(409, 'PHONE_IN_USE', error?.message);
      profile = { id: created.user.id, role: 'customer', full_name: null };
    }

    // Owner role wins if they own any brand; otherwise manager.
    const isOwnerMapping = body.outletId === null;
    const { data: otherOwner } = await admin.from('merchant_staff').select('id').eq('user_id', profile.id).is('outlet_id', null).limit(1);
    const role = isOwnerMapping || (otherOwner?.length ?? 0) > 0 ? 'merchant_owner' : 'merchant_manager';
    await admin.from('profiles').update({ role, full_name: profile.full_name || body.fullName }).eq('id', profile.id);

    const { data: staff, error: sErr } = await admin.from('merchant_staff')
      .insert({ user_id: profile.id, brand_id: body.brandId, outlet_id: body.outletId }).select('*').single();
    if (sErr) return fail(409, 'ALREADY_MAPPED', 'This person already has this access');
    return ok({ staff, role }, 201);
  }

  // remove
  const { data: row } = await admin.from('merchant_staff').delete().eq('id', body.staffId).select('user_id').maybeSingle();
  if (!row) return fail(404, 'NOT_FOUND');
  const { data: left } = await admin.from('merchant_staff').select('outlet_id').eq('user_id', row.user_id);
  const role = !left?.length ? 'customer' : left.some((l) => l.outlet_id === null) ? 'merchant_owner' : 'merchant_manager';
  await admin.from('profiles').update({ role }).eq('id', row.user_id);
  return ok({ removed: body.staffId, role });
});
