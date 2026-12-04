export default function Loading() {
  return (
    <main
      id="main-content"
      aria-busy="true"
      className="mx-auto min-h-[65vh] max-w-xl px-6 py-24 text-center"
    >
      <div className="mx-auto mb-6 size-10 rounded-full border-2 border-[var(--line)] border-t-[var(--primary)] motion-safe:animate-spin" />
      <p role="status" className="text-sm text-[var(--muted)]">
        نُهيّئ لك مجلسًا يليق بفضولك…
      </p>
    </main>
  )
}
