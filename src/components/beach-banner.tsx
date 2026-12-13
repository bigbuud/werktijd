/** Strandje met palmbomen als achtergrond van de weekendmelding. Zelf getekend, dus scherp op elk scherm. */
function Frond() {
  return (
    <path
      id="wt-frond"
      d="M0 0 C 18 -26 58 -30 92 -4 C 60 -16 26 -10 0 0 Z"
      fill="#4c9a3a"
    />
  );
}

export function BeachBanner({ children }: { children: React.ReactNode }) {
  const fronds = [-175, -145, -115, -80, -45, -12, 20, 155];
  const small = [-165, -125, -85, -45, -5, 25, 160];
  return (
    <div className="relative min-h-52 w-full overflow-hidden rounded-[2rem] aspect-[10/3]">
      <svg
        aria-hidden="true"
        viewBox="0 0 800 240"
        preserveAspectRatio="xMinYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="wt-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8ed2f3" />
            <stop offset="1" stopColor="#dff4fb" />
          </linearGradient>
          <linearGradient id="wt-sea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3cb9d9" />
            <stop offset="1" stopColor="#1f9cc4" />
          </linearGradient>
          <Frond />
        </defs>
        <rect width="800" height="240" fill="url(#wt-sky)" />
        {/* wolken */}
        <g fill="#fff" opacity="0.85">
          <ellipse cx="640" cy="70" rx="60" ry="16" />
          <ellipse cx="680" cy="56" rx="38" ry="18" />
          <ellipse cx="320" cy="120" rx="46" ry="9" opacity="0.7" />
          <ellipse cx="560" cy="124" rx="50" ry="8" opacity="0.7" />
        </g>
        {/* zee */}
        <rect y="150" width="800" height="90" fill="url(#wt-sea)" />
        <g stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" fill="none">
          <path d="M300 168 q30 -6 60 0 t60 0" />
          <path d="M480 184 q30 -6 60 0 t60 0" />
          <path d="M600 160 q30 -6 60 0 t60 0" />
          <path d="M380 200 q30 -6 60 0 t60 0" />
        </g>
        {/* zeilboot */}
        <g transform="translate(705 150)">
          <path d="M-22 0 L22 0 L14 9 L-14 9 Z" fill="#6b7785" />
          <path d="M0 -4 L0 -46 L24 -4 Z" fill="#fff" />
          <path d="M-3 -4 L-3 -34 L-18 -4 Z" fill="#eef3f6" />
          <rect x="-1" y="-48" width="2" height="48" fill="#6b7785" />
        </g>
        {/* meeuwen */}
        <g stroke="#7b8794" strokeWidth="2" fill="none" strokeLinecap="round">
          <path d="M560 70 q8 -8 16 0 q8 -8 16 0" />
          <path d="M600 96 q6 -6 12 0 q6 -6 12 0" />
        </g>
        {/* strand */}
        <path
          d="M0 240 L0 186 Q130 168 270 200 Q420 228 580 234 Q700 238 800 237 L800 240 Z"
          fill="#f3dba3"
        />
        <path
          d="M0 186 Q130 168 270 200 Q420 228 580 234 Q700 238 800 237"
          fill="none"
          stroke="#fff"
          strokeWidth="5"
          strokeLinecap="round"
          opacity="0.9"
        />
        {/* kleine palm achter */}
        <path d="M170 212 Q 172 170 160 122" fill="none" stroke="#9a6b38" strokeWidth="7" strokeLinecap="round" />
        {small.map((a) => (
          <use key={a} href="#wt-frond" transform={`translate(160 122) rotate(${a}) scale(0.72)`} />
        ))}
        {/* grote palm */}
        <path d="M64 214 Q 84 162 92 78" fill="none" stroke="#a0703a" strokeWidth="10" strokeLinecap="round" />
        {fronds.map((a) => (
          <use key={a} href="#wt-frond" transform={`translate(92 78) rotate(${a})`} />
        ))}
        <circle cx="90" cy="84" r="5" fill="#7a4f25" />
        <circle cx="99" cy="86" r="4.5" fill="#7a4f25" />
        {/* ligstoel: houten frame met blauw-wit gestreept doek */}
        <g transform="translate(190 226) scale(1.2)" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <path d="M6 -60 L42 0" stroke="#a0703a" strokeWidth="4.5" />
          <path d="M72 -40 L54 0" stroke="#a0703a" strokeWidth="4.5" />
          <path d="M26 -26 L64 -4" stroke="#a0703a" strokeWidth="4" />
          <path d="M2 -58 Q30 -28 46 -24 L72 -38" stroke="#fff" strokeWidth="12" strokeLinecap="butt" />
          <path
            d="M2 -58 Q30 -28 46 -24 L72 -38"
            stroke="#2f7fb5"
            strokeWidth="12"
            strokeLinecap="butt"
            strokeDasharray="7 7"
          />
          <path d="M0 -64 L8 -52 M70 -46 L76 -32" stroke="#a0703a" strokeWidth="4.5" />
        </g>
        {/* grasjes */}
        <g stroke="#5aa043" strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M14 214 q4 -22 -4 -34 M22 214 q2 -16 10 -26 M30 216 q6 -14 2 -22" />
        </g>
      </svg>
      <div className="relative flex min-h-52 items-center justify-center px-8 py-8 text-center md:px-28">
        {children}
      </div>
    </div>
  );
}
