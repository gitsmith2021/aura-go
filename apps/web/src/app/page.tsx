import { strings } from '@aurago/shared';

const t = strings();

export default function Home() {
  return (
    <main className="flex min-h-screen">
      <aside className="w-64 bg-brand-purple-900 p-xl text-text-on-brand">
        <p className="text-overline uppercase text-brand-gold-500">{t.common.appName}</p>
        <div className="glass mt-md rounded-lg p-sm text-body-md">Merchant</div>
      </aside>
      <section className="flex-1 p-2xl">
        <h1 className="text-h1 text-text-primary">{t.merchant.liveOrders}</h1>
        <div className="mt-lg rounded-lg border border-border-default bg-surface-white p-lg text-body-md text-text-secondary">
          {t.dev.setupOk}
        </div>
      </section>
    </main>
  );
}
