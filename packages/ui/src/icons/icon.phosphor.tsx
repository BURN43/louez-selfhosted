import type { CSSProperties } from "react";

import type { Icon, IconProps } from "@phosphor-icons/react";
import { cn } from "@louez/utils";

/**
 * The app's three looks of a Phosphor icon (https://phosphoricons.com, MIT, see
 * THIRD_PARTY_LICENSES.md). The barrels (`index`, `line`, `fill`, `glass`)
 * import each glyph from its own server-safe module (`dist/ssr/<Name>`): no
 * context, so server components can draw it, and only the glyphs named there
 * reach the bundle.
 */
export type { IconProps };

// Phosphor's regular weight is a 1.125px line on an 18px icon, drawn as a filled
// outline. The icons around it (lucide) hold 1.5px, so the outline gets a stroke of
// its own for the difference. `--icon-stroke` is the line's full width at
// 18px; one unit of 18px is 14.222 of Phosphor's 256. The stroke sits on the
// paths: a parent's `[&_svg]:stroke-*`, meant for lucide, does not reach it.
const LINE =
  "overflow-visible *:stroke-current *:[stroke-linejoin:round] *:[stroke-width:calc((var(--icon-stroke,1.5)-1.125)*14.222px)]";

/** A line icon, 18px by default; `strokeWidth` is the line's width at 18px. */
export const lineIcon = (Glyph: Icon, glyphProps?: Pick<IconProps, "mirrored">) => {
  const LineIcon = ({ className, strokeWidth, style, ...props }: IconProps) => (
    <Glyph
      size={18}
      {...glyphProps}
      {...props}
      className={cn(LINE, className)}
      style={
        strokeWidth === undefined
          ? style
          : ({ ...style, "--icon-stroke": strokeWidth } as CSSProperties)
      }
    />
  );
  return LineIcon;
};

/**
 * A solid icon, 18px by default. A glyph made of lines only (a link, a
 * waveform) has no area to fill: Phosphor's `fill` puts it on a solid square,
 * so those take `bold` instead.
 */
export const fillIcon = (Glyph: Icon, weight: "fill" | "bold" = "fill") => {
  const FillIcon = (props: IconProps) => <Glyph size={18} weight={weight} {...props} />;
  return FillIcon;
};

/** A two-tone icon for illustrations, 24px by default: an ink outline over a pane. */
export const duotoneIcon = (Glyph: Icon) => {
  const DuotoneIcon = ({ className, ...props }: IconProps) => (
    <Glyph
      size={24}
      weight="duotone"
      {...props}
      className={cn(
        "fill-(--glass-ink) *:[[opacity]]:fill-(--glass-pane) *:[[opacity]]:opacity-100",
        className,
      )}
    />
  );
  return DuotoneIcon;
};
