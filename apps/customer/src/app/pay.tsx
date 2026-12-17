import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { color, layout, spacing } from '@aurago/shared';
import { Button, Icon, Note, Txt } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { useCart } from '@/lib/cart';
import { sb } from '@/lib/supabase';
import { t } from '@/i18n/en';

type Phase = 'checkout' | 'confirming' | 'slow' | 'cancelled' | 'failed';
const SLOW_AFTER_MS = 45_000;

/** Razorpay Checkout page. Values are JSON-encoded so nothing from params can break out of the script. */
function checkoutHtml(p: { keyId: string; orderId: string; amount: number; name: string; contact: string }) {
  const opts = JSON.stringify({
    key: p.keyId, order_id: p.orderId, amount: p.amount, currency: 'INR', name: 'Aura Go',
    prefill: { name: p.name, contact: p.contact ? `+${p.contact}` : '' },
    theme: { color: color.brand.purple700 },
  });
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="https://checkout.razorpay.com/v1/checkout.js"></script></head>
<body style="margin:0;background:${color.surface.canvas}"><script>
  function send(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}
  var o=${opts};
  o.handler=function(r){send({type:'success',paymentId:r.razorpay_payment_id});};
  o.modal={ondismiss:function(){send({type:'dismiss'});},confirm_close:true};
  try{var rz=new Razorpay(o);rz.on('payment.failed',function(e){send({type:'failed',reason:e&&e.error&&e.error.description});});rz.open();}
  catch(e){send({type:'failed',reason:String(e)});}
</script></body></html>`;
}

/**
 * Payment. The Razorpay success callback is UI only — the order exists only after the signature-verified
 * webhook marks the checkout paid. We wait for that via Realtime on `checkouts`, with polling as a fallback.
 */
export default function Pay() {
  const p = useLocalSearchParams<{ checkoutId: string; keyId: string; orderId: string; amount: string; name?: string; contact?: string }>();
  const cart = useCart();
  const [phase, setPhase] = useState<Phase>('checkout');
  const html = useMemo(() => checkoutHtml({ keyId: p.keyId, orderId: p.orderId, amount: Number(p.amount), name: p.name ?? '', contact: p.contact ?? '' }),
    [p.keyId, p.orderId, p.amount, p.name, p.contact]);

  // Android back during checkout = cancel; while confirming, stay put.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phase === 'checkout') { setPhase('cancelled'); return true; }
      return phase === 'confirming';
    });
    return () => sub.remove();
  }, [phase]);

  // Wait for the webhook to create the order. Start listening as soon as the screen opens
  // (the webhook can arrive before the WebView reports success).
  useEffect(() => {
    let done = false;
    const go = (orderId: string) => {
      if (done) return;
      done = true;
      cart.clear();
      router.replace({ pathname: '/order/[id]', params: { id: orderId } });
    };
    const check = async () => {
      const { data } = await sb().from('checkouts').select('status, order_id').eq('id', p.checkoutId).maybeSingle();
      if (data?.status === 'paid' && data.order_id) go(data.order_id as string);
    };
    // `checkout:{id}` is a private channel: only this checkout's customer may join.
    const client = sb();
    let ch: ReturnType<typeof client.channel> | null = null;
    void client.realtime.setAuth().then(() => {
      if (done) return;
      ch = client.channel(`checkout:${p.checkoutId}`, { config: { private: true } })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'checkouts', filter: `id=eq.${p.checkoutId}` },
          (msg) => { const r = msg.new as { status?: string; order_id?: string | null }; if (r.status === 'paid' && r.order_id) go(r.order_id); })
        .subscribe();
    });
    const poll = setInterval(() => { void check(); }, 4000);
    return () => { done = true; clearInterval(poll); if (ch) void client.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.checkoutId]);

  useEffect(() => {
    if (phase !== 'confirming') return;
    const id = setTimeout(() => setPhase('slow'), SLOW_AFTER_MS);
    return () => clearTimeout(id);
  }, [phase]);

  function onMessage(e: WebViewMessageEvent) {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { type: string };
      if (m.type === 'success') setPhase('confirming');
      else if (m.type === 'dismiss') setPhase((cur) => (cur === 'checkout' ? 'cancelled' : cur));
      else if (m.type === 'failed') setPhase('failed');
    } catch { /* ignore */ }
  }

  if (phase === 'checkout') {
    return (
      <View style={{ flex: 1, backgroundColor: color.surface.canvas }}>
        <WebView source={{ html, baseUrl: 'https://checkout.razorpay.com' }} originWhitelist={['https://*']} onMessage={onMessage}
          javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false} startInLoadingState
          renderLoading={() => <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={color.brand.purple700} /></View>}
          onError={() => setPhase('failed')} />
      </View>
    );
  }

  return (
    <Screen title={t.pay.title} onBack={() => (phase === 'confirming' ? undefined : router.back())} scroll={false}>
      <View style={{ flex: 1, padding: layout.screenPaddingX, justifyContent: 'center', gap: spacing.lg }}>
        {phase === 'confirming' || phase === 'slow' ? (
          <>
            <ActivityIndicator size="large" color={color.brand.purple700} />
            <Txt v="h2" center>{t.pay.confirming}</Txt>
            <Txt v="bodyMedium" c={color.text.secondary} center>{t.pay.confirmingHelp}</Txt>
            {phase === 'slow' && (
              <>
                <Note tone="warning">{t.pay.slow}</Note>
                <Button title={t.pay.toOrders} variant="secondary" onPress={() => router.replace('/orders')} />
              </>
            )}
          </>
        ) : (
          <>
            <View style={{ alignItems: 'center' }}>
              <Icon name={phase === 'failed' ? 'alert-circle' : 'x-circle'} size={48} tint={phase === 'failed' ? color.status.errorFg : color.text.secondary} />
            </View>
            <Txt v="h3" center>{phase === 'failed' ? t.pay.failed : t.pay.cancelled}</Txt>
            <Button title={t.common.retry} onPress={() => setPhase('checkout')} />
            <Button title={t.cart.title} variant="ghost" onPress={() => router.back()} />
          </>
        )}
      </View>
    </Screen>
  );
}
