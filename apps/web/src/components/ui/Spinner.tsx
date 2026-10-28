export function Spinner({ small }: { small?: boolean }) {
  const s = small ? 'h-4 w-4' : 'h-6 w-6';
  return <span aria-hidden className={`${s} inline-block animate-spin rounded-full border-2 border-current border-t-transparent`} />;
}

export function Loading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-sm p-xl text-body-md text-text-secondary">
      <Spinner /> {label}
    </div>
  );
}
