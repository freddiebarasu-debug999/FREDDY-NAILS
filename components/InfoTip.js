// Small "i" button. Tap it to show or hide a short explanation.
export default function InfoTip({ label, children }) {
  return (
    <details className="mt-3 text-xs text-[#c9c0b6]">
      <summary className="inline-flex cursor-pointer list-none items-center gap-2 py-1 [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="flex h-5 w-5 items-center justify-center rounded-full border border-[#d6b36a] font-serif italic text-[#d6b36a]">i</span>
        {label}
      </summary>
      <p className="mt-2 max-w-[520px] rounded-lg border border-[#d6b36a]/20 bg-[#d6b36a]/[0.06] px-3 py-2 leading-relaxed">{children}</p>
    </details>
  );
}
