export function fireLevel(item: { fireLevel?: unknown; featured?: unknown }) {
  const level = Number(item.fireLevel ?? (item.featured ? 1 : 0));
  return [1, 2, 3].includes(level) ? level : 0;
}

export function Flames({ level }: { level: number }) {
  return level ? <span className="whitespace-nowrap" role="img" aria-label={`Mức quan trọng ${level} trên 3`}>{'🔥'.repeat(level)}</span> : null;
}

export function FireSelect({ value, onChange, label = 'Mức quan trọng' }: {
  value: number;
  onChange: (level: number) => void;
  label?: string;
}) {
  return <label className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-700">
    {label}
    <select className="rounded-lg border border-orange-200 bg-white px-2 py-2" value={value}
      onChange={e => onChange(Number(e.target.value))}>
      <option value={0}>Không đánh dấu</option>
      {[1, 2, 3].map(level => <option key={level} value={level}>{'🔥'.repeat(level)} Mức {level}</option>)}
    </select>
  </label>;
}
