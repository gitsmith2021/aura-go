// POST /functions/v1/rider-admin   (brand owner of the rider's brand, or admin; signed in)
// Rider onboarding lifecycle: draft → verified → active → suspended (+ deactivate).
//   create      — creates the Supabase Auth user (phone, no password) + rider + branch mapping
//   update      — name, vehicle number, branch mapping
//   verify      — records background verification; requires the mandatory documents
//   activate    — verified/suspended → active; sends the app-link SMS when MSG91 is configured
//   suspend     — active → suspended, goes offline (can be re-activated)
//   deactivate  — blocks login immediately (profile inactive + auth ban). Admin can re-activate.
import { z } from 'npm:zod@4.6.7';
import { admin, requireUser } from '../_shared/supabase.ts';
import { fail, ok, preflight } from '../_shared/http.ts';
import { isAdmin, loadActor, ownsBrand } from '../_shared/actor.ts';
import { normaliseIndianMobile } from '../_shared/signature.ts';
import { sendTemplateSms } from '../_shared/sms.ts';

export const REQUIRED_DOCS = ['driving_licence', 'vehicle_rc', 'id_proof', 'photo'] as const;

const input = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    fullName: z.string().trim().min(2).max(80),
    phone: z.string().min(10).max(16),
    vehicleNumber: z.string().trim().max(20).optional(),
    outletIds: z.array(z.uuid()).min(1).max(20),
  }),
  z.object({
    action: z.literal('update'),
    riderId: z.uuid(),
    fullName: z.string().trim().min(2).max(80).optional(),
    vehicleNumber: z.string().trim().max(20).nullable().optional(),
    outletIds: z.array(z.uuid()).min(1).max(20).optional(),
  }),
  z.object({ action: z.literal('verify'), riderId: z.uuid(), notes: z.string().trim().min(3).max(500) }),
  z.object({ action: z.literal('activate'), riderId: z.uuid() }),
  z.object({ action: z.literal('suspend'), riderId: z.uuid(), reason: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal('deactivate'), riderId: z.uuid(), reason: z.string().trim().max(300).optional() }),
]);

const BAN_FOREVER = '876000h'; // ~100 years

Deno.serve(async (req) => {
  const pre = preflight(req); if (pre) return pre;
  if (req.method !== 'POST') return fail(405, 'INVALID_INPUT', 'POST only');
  const user = await requireUser(req);
  if (!user) return fail(401, 'UNAUTHORIZED');
  const actor = await loadActor(user.id);
  if (!actor?.isActive) return fail(403, 'FORBIDDEN');

  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, 'INVALID_INPUT', 'Check the rider details', parsed.error.issues);
  const body = parsed.data;

  // ---------------- create ----------------
  if (body.action === 'create') {
    const phone = normaliseIndianMobile(body.phone);
    if (!phone) return fail(400, 'INVALID_PHONE', 'Enter a valid 10-digit mobile number');

    const { data: outlets } = await admin.from('outlets').select('id, brand_id').in('id', body.outletIds);
    const brands = new Set((outlets ?? []).map((o) => o.brand_id));
    if (!outlets || outlets.length !== body.outletIds.length || brands.size !== 1) {
      return fail(400, 'INVALID_OUTLETS', 'Choose branches of one restaurant');
    }
    const brandId = [...brands][0]!;
    if (!ownsBrand(actor, brandId)) return fail(403, 'FORBIDDEN', 'Only the restaurant owner can add riders');

    const { data: existing } = await admin.from('profiles').select('id').eq('phone', phone).maybeSingle();
    if (existing) return fail(409, 'PHONE_IN_USE', 'This mobile number already has an account');

    const { data: created, error: authErr } = await admin.auth.admin.createUser({
      phone, phone_confirm: true, user_metadata: { full_name: body.fullName }, app_metadata: { role: 'rider' },
    });
    if (authErr || !created.user) return fail(409, 'PHONE_IN_USE', authErr?.message);
    const riderId = created.user.id;

    const cleanup = async () => { await admin.auth.admin.deleteUser(riderId); };
    const { error: pErr } = await admin.from('profiles').update({ role: 'rider', full_name: body.fullName }).eq('id', riderId);
    const { error: rErr } = pErr ? { error: pErr } : await admin.from('riders').insert({
      id: riderId, brand_id: brandId, full_name: body.fullName, phone,
      vehicle_number: body.vehicleNumber || null, status: 'draft', created_by: actor.id,
    });
    const { error: mErr } = rErr ? { error: rErr } : await admin.from('rider_outlets')
      .insert(body.outletIds.map((outlet_id) => ({ rider_id: riderId, outlet_id })));
    if (pErr || rErr || mErr) {
      await cleanup();
      console.error('rider create failed', pErr ?? rErr ?? mErr);
      return fail(500, 'INTERNAL', 'Could not create rider');
    }
    const { data: rider } = await admin.from('riders').select('*').eq('id', riderId).single();
    return ok({ rider }, 201);
  }

  // ---------------- everything else acts on an existing rider ----------------
  const { data: rider } = await admin.from('riders').select('*').eq('id', body.riderId).maybeSingle();
  if (!rider) return fail(404, 'RIDER_NOT_FOUND');
  if (!ownsBrand(actor, rider.brand_id)) return fail(403, 'FORBIDDEN');

  const setRider = async (patch: Record<string, unknown>) => {
    const { data, error } = await admin.from('riders').update(patch).eq('id', rider.id).select('*').single();
    if (error) throw error;
    return data;
  };

  try {
    switch (body.action) {
      case 'update': {
        if (body.outletIds) {
          const { data: outlets } = await admin.from('outlets').select('id, brand_id').in('id', body.outletIds);
          if (!outlets || outlets.length !== body.outletIds.length || outlets.some((o) => o.brand_id !== rider.brand_id)) {
            return fail(400, 'INVALID_OUTLETS', 'Branches must belong to this restaurant');
          }
          await admin.from('rider_outlets').delete().eq('rider_id', rider.id).not('outlet_id', 'in', `(${body.outletIds.join(',')})`);
          await admin.from('rider_outlets').upsert(body.outletIds.map((outlet_id) => ({ rider_id: rider.id, outlet_id })),
            { onConflict: 'rider_id,outlet_id', ignoreDuplicates: true });
        }
        const patch: Record<string, unknown> = {};
        if (body.fullName) patch.full_name = body.fullName;
        if (body.vehicleNumber !== undefined) patch.vehicle_number = body.vehicleNumber || null;
        const updated = Object.keys(patch).length ? await setRider(patch) : rider;
        if (body.fullName) await admin.from('profiles').update({ full_name: body.fullName }).eq('id', rider.id);
        return ok({ rider: updated });
      }

      case 'verify': {
        if (!['draft', 'verified'].includes(rider.status)) return fail(409, 'TRANSITION_NOT_ALLOWED', `Rider is ${rider.status}`);
        const { data: docs } = await admin.from('rider_documents').select('doc_type').eq('rider_id', rider.id);
        const have = new Set((docs ?? []).map((d) => d.doc_type));
        const missing = REQUIRED_DOCS.filter((d) => !have.has(d));
        if (missing.length) return fail(422, 'DOCUMENTS_MISSING', 'Upload all required documents first', { missing });
        return ok({ rider: await setRider({
          status: 'verified', bg_verified_by: actor.id, bg_verified_at: new Date().toISOString(), bg_notes: body.notes,
        }) });
      }

      case 'activate': {
        const { data: profile } = await admin.from('profiles').select('is_active').eq('id', rider.id).single();
        if (!profile?.is_active) {
          // Only admins can undo a deactivation.
          if (!isAdmin(actor)) return fail(403, 'FORBIDDEN', 'Ask the platform admin to re-activate this rider');
          await admin.from('profiles').update({ is_active: true }).eq('id', rider.id);
          await admin.auth.admin.updateUserById(rider.id, { ban_duration: 'none' });
        }
        if (!['verified', 'suspended'].includes(rider.status) || !rider.bg_verified_at) {
          return fail(409, 'TRANSITION_NOT_ALLOWED', 'Record background verification first');
        }
        const updated = await setRider({ status: 'active' });
        const sms = rider.status === 'verified'
          ? await sendTemplateSms(rider.phone, 'MSG91_RIDER_INVITE_TEMPLATE_ID', { name: rider.full_name })
          : { sent: false, reason: 're-activation' };
        return ok({ rider: updated, smsSent: sms.sent, smsNote: sms.reason });
      }

      case 'suspend': {
        if (rider.status !== 'active') return fail(409, 'TRANSITION_NOT_ALLOWED', `Rider is ${rider.status}`);
        return ok({ rider: await setRider({ status: 'suspended', is_online: false }) });
      }

      case 'deactivate': {
        await admin.from('profiles').update({ is_active: false }).eq('id', rider.id);
        const { error } = await admin.auth.admin.updateUserById(rider.id, { ban_duration: BAN_FOREVER });
        if (error) console.error('ban failed', error);
        const updated = await setRider({ status: rider.status === 'draft' ? 'draft' : 'suspended', is_online: false });
        return ok({ rider: updated, deactivated: true });
      }
    }
  } catch (e) {
    console.error('rider-admin failed', body.action, e);
    return fail(500, 'INTERNAL');
  }
  return fail(400, 'INVALID_INPUT');
});
