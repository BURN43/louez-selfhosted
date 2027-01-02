import { cn } from "@louez/utils";

import type { SketchPalette } from "./sketch-palette";

interface SketchSearchResultProps {
  palette: SketchPalette;
  /** The store's name, the site name above the result. */
  name: string;
  /** The public host. */
  host: string;
  icon: string | null;
  title: string;
  description: string;
}

/** A Google result at its real size. */
export const SketchSearchResult = ({
  palette: p,
  name,
  host,
  icon,
  title,
  description,
}: SketchSearchResultProps) => (
  <div
    className={cn("flex flex-col gap-m corner-xl edge-s p-xxl", p.line, p.surface)}
    data-slot="sketch-search-result"
  >
    <div className="flex items-center gap-l">
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center overflow-hidden corner-full edge-s",
          p.line,
          p.fillSoft,
        )}
      >
        {icon ? (
          <img src={icon} alt="" className="h-full w-full object-contain p-xxs" />
        ) : (
          <span className={cn("text-body-s font-heavy", p.textSoft)}>
            {name.charAt(0).toUpperCase()}
          </span>
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className={cn("truncate text-body-m", p.text)}>{name}</span>
        <span className={cn("truncate text-body-s", p.textSoft)}>{host}</span>
      </span>
    </div>
    <p className="truncate text-body-xl text-[#1a0dab] dark:text-[#8ab4f8]">{title}</p>
    <p className={cn("line-clamp-2 text-body-m break-words", p.textSoft)}>{description}</p>
  </div>
);
