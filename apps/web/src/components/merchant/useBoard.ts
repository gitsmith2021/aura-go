'use client';
import { useEffect, useRef } from 'react';
import { must, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import type { BoardOrder, Rider } from '@/lib/types';

const ACTIVE = ['placed', 'accepted', 'preparing', 'ready', 'picked_up'];

/** Live orders + mapped riders for one outlet, refreshed by Realtime. */
export function useBoard(outletId: string | undefined) {
  const orders = useLoad(async () => {
    if (!outletId) return [] as BoardOrder[];
    return must(await sb().from('orders')
      .select('id, order_no, status, placed_at, accepted_at, ready_at, picked_up_at, rider_id, item_total, grand_total, notes, address_snapshot, customer_phone, outlet_id, order_items(name, variant_name, quantity, addons), delivery_assignments(id, rider_id, status, ack_deadline)')
      .eq('outlet_id', outletId).in('status', ACTIVE).order('placed_at', { ascending: true })) as BoardOrder[];
  }, [outletId]);

  const riders = useLoad(async () => {
    if (!outletId) return [] as Rider[];
    return must(await sb().from('riders')
      .select('id, brand_id, full_name, phone, vehicle_number, status, bg_verified_at, bg_notes, is_online, last_seen_at, created_at, rider_outlets!inner(outlet_id)')
      .eq('rider_outlets.outlet_id', outletId).order('full_name')) as Rider[];
  }, [outletId]);

  // Realtime: refetch (debounced) on any change visible to this user.
  const reloadOrders = useRef(orders.reload);
  const reloadRiders = useRef(riders.reload);
  useEffect(() => { reloadOrders.current = orders.reload; reloadRiders.current = riders.reload; });

  useEffect(() => {
    if (!outletId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const bump = () => { clearTimeout(timer); timer = setTimeout(() => reloadOrders.current(), 300); };
    // `board:{outlet_id}` is a private channel: only this branch's staff and admins may join.
    const client = sb();
    let channel: ReturnType<typeof client.channel> | null = null;
    let gone = false;
    void client.realtime.setAuth().then(() => {
      if (gone) return;
      channel = client.channel(`board:${outletId}`, { config: { private: true } })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `outlet_id=eq.${outletId}` }, bump)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_assignments' }, bump)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'riders' }, () => reloadRiders.current())
        .subscribe();
    });
    // Safety net in case a realtime event is missed (flaky shop Wi-Fi).
    const poll = setInterval(() => reloadOrders.current(), 30000);
    return () => { gone = true; clearTimeout(timer); clearInterval(poll); if (channel) void client.removeChannel(channel); };
  }, [outletId]);

  return { orders, riders };
}
