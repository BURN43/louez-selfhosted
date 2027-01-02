import Svg, { Circle, Ellipse, Line, Path, Polygon, Polyline, Rect } from "react-native-svg";

import type { IconShape } from "./icon-shape";

const ELEMENTS = {
  path: Path,
  line: Line,
  rect: Rect,
  circle: Circle,
  ellipse: Ellipse,
  polyline: Polyline,
  polygon: Polygon,
} as const;

interface LineIconProps {
  shapes: readonly IconShape[];
  color: string;
  size: number;
  /** Side of the icon's drawing (24 for Lucide, 256 for the tab icons). */
  viewBox: number;
  strokeWidth: number;
  /** Phosphor draws its lines as filled outlines: their colour. */
  fill?: string;
}

/** A line icon (Lucide, Phosphor) drawn with react-native-svg. */
export const LineIcon = ({
  shapes,
  color,
  size,
  viewBox,
  strokeWidth,
  fill = "none",
}: LineIconProps) => (
  <Svg
    width={size}
    height={size}
    viewBox={`0 0 ${viewBox} ${viewBox}`}
    fill={fill}
    stroke={color}
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {shapes.map((shape) => {
      const Element = ELEMENTS[shape.tag];
      // A shape is known by its geometry: no two shapes of an icon are the same.
      return <Element key={`${shape.tag}:${JSON.stringify(shape.attrs)}`} {...shape.attrs} />;
    })}
  </Svg>
);
