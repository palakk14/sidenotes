export function TrashIcon({ empty = false }: { empty?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 80 76" width={empty ? 104 : 22} fill="none"
      stroke="currentColor" strokeWidth={empty ? 2 : 4} strokeLinecap="round" strokeLinejoin="round">
      {empty && <path d="M10 26q1 7 6 8-5 0-6 8-1-8-6-8 5-1 6-8Zm55-18q1 8 7 9-6 1-7 9-1-8-7-9 6-1 7-9ZM63 46l5-5m-3 11 8-1M16 13l-4-5" />}
      <g transform={empty ? "rotate(6 40 40)" : "translate(-16 -16) scale(1.4)"}>
        <path fill={empty ? "#ffc3da" : "none"} d="M20 25l5 39q13 2 30 0l5-39Z" />
        <g transform={empty ? "rotate(-15 20 24)" : undefined}>
          <path d="M32 17v-6h16v6" />
          <path fill={empty ? "#ffe4ee" : "none"} d="M16 25v-7q24-2 48 0v7Z" />
        </g>
        {empty ? <path fill="#fff9ee" d="M40 53C18 38 36 32 40 41c5-10 21-1 0 12Z" /> : <path d="M34 35l1 18m11-18-1 18" />}
      </g>
    </svg>
  );
}

export function TrashItemIcon({ folder }: { folder: boolean }) {
  return (
    <svg aria-hidden="true" width="34" viewBox="0 0 36 36" stroke="#74354e" strokeWidth="1.5" strokeLinejoin="round">
      {folder ? <>
        <path fill="#ffb8d2" d="M3 29V7h11l4 4h14v18Z" />
        <path fill="#ffd5e4" d="M3 29l3-15h28l-3 15Z" />
      </> : <>
        <path fill="#ffebbc" d="M7 3h15l7 7v23H7Z" />
        <path fill="#fffaf1" d="M22 3v8h7" />
        <path d="M12 16h12m-12 5h12m-12 5h7" />
      </>}
    </svg>
  );
}
