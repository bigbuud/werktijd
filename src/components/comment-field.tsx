import { useLayoutEffect, useRef, useState } from "react";

/**
 * Opmerkingveld: in rust één regel (lange tekst eindigt op …), bij klikken groeit het veld mee
 * met de tekst zodat je alles ziet en kunt aanpassen. Enter bevestigt, er komen geen nieuwe regels.
 */
export function CommentField({
  value,
  onChange,
  onBlur,
  className,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  onBlur: () => void;
  className: string;
  label: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    // scrollHeight telt de rand niet mee; die tellen we er bij op zodat de laatste regel niet wegvalt.
    const border = el.offsetHeight - el.clientHeight;
    el.style.height = open ? `${el.scrollHeight + border}px` : "";
  }, [value, open]);

  return (
    <textarea
      ref={ref}
      rows={1}
      maxLength={500}
      placeholder="Opmerking"
      aria-label={label}
      title={!open && value.length > 25 ? value : undefined}
      className={`${className} resize-none py-2 leading-snug md:py-1.5 ${
        open ? "" : "overflow-hidden text-ellipsis whitespace-nowrap"
      }`}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, " "))}
      onFocus={() => setOpen(true)}
      onBlur={() => {
        setOpen(false);
        onBlur();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}
