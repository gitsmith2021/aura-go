import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import type { CheckoutCreated, Quote } from '@aurago/shared';
import { color, spacing } from '@aurago/shared';
import { Button, Card, Divider, Field, Icon, Note, QtyStepper, Row, Txt, VegMark } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { AppError, callFn, messageOf, rpc } from '@/lib/api';
import { useAddress } from '@/lib/address';
import { useCart } from '@/lib/cart';
import { inr } from '@/lib/format';
import { useSession } from '@/lib/session';
import { t } from '@/i18n/en';

const BillRow = ({ label, value, strong }: { label: string; value: number; strong?: boolean }) => (
  <Row style={{ justifyContent: 'space-between' }}>
    <Txt v={strong ? 'bodyStrong' : 'bodyMedium'} c={strong ? color.text.primary : color.text.secondary}>{label}</Txt>
    <Txt v={strong ? 'numericPrice' : 'bodyMedium'}>{inr(value)}</Txt>
  </Row>
);

/** C06 — Cart & bill. Every amount on this screen's bill comes from the server (`quote_cart`). */
export default function CartScreen() {
  const cart = useCart();
  const { current } = useAddress();
  const { profile } = useSession();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [notesOpen, setNotesOpen] = useState(!!cart.notes);

  const linesKey = JSON.stringify(cart.lines.map((l) => [l.itemId, l.variantId, l.addonIds, l.qty]));
  useEffect(() => {
    if (!cart.outletId || !current || !cart.lines.length) return;
    let alive = true;
    const id = setTimeout(() => {
      setQuoting(true);
      rpc<Quote>('quote_cart', {
        p_outlet: cart.outletId, p_address: current.id,
        p_lines: cart.lines.map(({ itemId, variantId, addonIds, qty }) => ({ itemId, variantId, addonIds, qty })),
      })
        .then((q) => { if (alive) { setQuote(q); setQuoteError(null); } })
        .catch((e) => { if (alive) { setQuote(null); setQuoteError(messageOf(e)); } })
        .finally(() => alive && setQuoting(false));
    }, 300);
    return () => { alive = false; clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey, cart.outletId, current?.id]);

  async function pay() {
    if (!cart.outletId || !current || !quote) return;
    setPaying(true);
    try {
      const c = await callFn<CheckoutCreated>('checkout-create', {
        outletId: cart.outletId, addressId: current.id, notes: cart.notes.trim() || undefined,
        lines: cart.lines.map(({ itemId, variantId, addonIds, qty }) => ({ itemId, variantId, addonIds, qty })),
      });
      router.push({ pathname: '/pay', params: {
        checkoutId: c.checkoutId, keyId: c.razorpay.keyId, orderId: c.razorpay.orderId, amount: String(c.razorpay.amount),
        name: profile?.full_name ?? '', contact: profile?.phone ?? '',
      } });
    } catch (e) {
      setQuoteError(e instanceof AppError ? e.message : messageOf(e));
    } finally { setPaying(false); }
  }

  if (!cart.lines.length) {
    return (
      <Screen title={t.cart.title}>
        <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing['3xl'] }}>
          <Icon name="shopping-bag" size={40} tint={color.brand.purple500} />
          <Txt v="h3">{t.cart.empty}</Txt>
          <Button title={t.cart.browse} variant="secondary" onPress={() => router.navigate('/')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen title={t.cart.title} footer={
      <>
        <Button title={quote ? t.cart.pay(inr(quote.grandTotal)) : quoting ? t.cart.priceUpdating : t.cart.pay('')}
          onPress={pay} loading={paying} disabled={!quote || quoting || !current} />
        <Txt v="caption" c={color.text.secondary} center>{t.cart.secured}</Txt>
      </>
    }>
      <Card style={{ gap: spacing.sm }}>
        <Txt v="bodyStrong">{cart.outletName}</Txt>
        {cart.lines.map((l) => {
          const priced = quote?.lines.find((p) => p.itemId === l.itemId && (p.variantId ?? null) === (l.variantId ?? null)
            && [...p.addons.map((a) => a.id)].sort().join() === [...(l.addonIds ?? [])].sort().join());
          return (
            <Row key={l.key} style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
              <View style={{ paddingTop: 3 }}><VegMark veg={l.isVeg} /></View>
              <View style={{ flex: 1 }}>
                <Txt v="bodyMedium">{l.name}</Txt>
                {(l.variantName || l.addonNames.length > 0) && (
                  <Txt v="caption" c={color.text.secondary}>{[l.variantName, ...l.addonNames].filter(Boolean).join(', ')}</Txt>
                )}
              </View>
              <View style={{ alignItems: 'flex-end', gap: spacing['2xs'] }}>
                <QtyStepper qty={l.qty} onAdd={() => cart.setQty(l.key, l.qty + 1)} onRemove={() => cart.setQty(l.key, l.qty - 1)} />
                <Txt v="bodyMedium">{inr(priced?.lineTotal ?? l.unitPrice * l.qty)}</Txt>
              </View>
            </Row>
          );
        })}
        <Divider />
        {notesOpen
          ? <Field label={t.cart.addInstructions.replace('+ ', '')} value={cart.notes} onChangeText={cart.setNotes} maxLength={300}
              placeholder={t.cart.instructionsPlaceholder} multiline />
          : (
            <Pressable accessibilityRole="button" onPress={() => setNotesOpen(true)} hitSlop={8}>
              <Txt v="labelButton" c={color.text.brand}>{t.cart.addInstructions}</Txt>
            </Pressable>
          )}
      </Card>

      <Card style={{ gap: spacing.xs }}>
        <Txt v="bodyStrong">{t.cart.bill}</Txt>
        {quote ? (
          <>
            <BillRow label={t.cart.itemTotal} value={quote.itemTotal} />
            <BillRow label={t.cart.deliveryFee} value={quote.deliveryFee} />
            <BillRow label={t.cart.platformFee} value={quote.platformFee} />
            <BillRow label={t.cart.gst} value={quote.taxTotal} />
            <Divider />
            <BillRow label={t.cart.toPay} value={quote.grandTotal} strong />
          </>
        ) : <Txt v="bodyMedium" c={color.text.secondary}>{quoteError ? '—' : t.cart.priceUpdating}</Txt>}
      </Card>
      {quoteError && <Note tone="error">{quoteError}</Note>}

      <Card style={{ gap: spacing['2xs'] }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt v="bodyStrong">{t.cart.deliverTo}{current ? ` · ${current.label}` : ''}</Txt>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push('/addresses')}>
            <Txt v="labelButton" c={color.text.brand}>{t.common.change}</Txt>
          </Pressable>
        </Row>
        <Txt v="caption" c={color.text.secondary}>
          {current ? [current.line1, current.line2, current.landmark, current.city, current.pincode].filter(Boolean).join(', ') : t.home.needAddress}
        </Txt>
      </Card>
    </Screen>
  );
}
