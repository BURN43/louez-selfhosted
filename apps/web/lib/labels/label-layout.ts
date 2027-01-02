import { LABEL_SIZES, type LabelSize, labelSize } from "@louez/api/contracts/printing";

/** 24 labels of 70 x 37 mm, without margins: a sheet every stationer sells. */
export const A4_LABEL: LabelSize = { width: 70, height: 37 };
export const A4_LABELS_PER_SHEET = 24;
/** Few printers reach the edge of an A4 sheet. */
const A4_LABEL_PADDING = 5;

const POINTS_PER_MM = 72 / 25.4;
/** "ANH-0007" in bold is this many times as wide as its letters are high. */
const NUMBER_WIDTH = 5.4;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Where a label's QR code and words go: side by side when it is wide, else one below the other. */
export const getLabelLayout = (size: LabelSize) => {
  const { width, height } = size;
  const padding =
    size === A4_LABEL ? A4_LABEL_PADDING : clamp(Math.min(width, height) * 0.08, 2, 5);
  const isWide = width > height * 1.3;
  const qrSize = isWide
    ? Math.min(height - 2 * padding, width * 0.45)
    : Math.min(width - 2 * padding, height * 0.55);
  const gap = padding;
  const textWidth = isWide ? width - 2 * padding - gap - qrSize : width - 2 * padding;
  const numberSize = clamp((textWidth * POINTS_PER_MM) / NUMBER_WIDTH, 7, 44);
  return { isWide, padding, gap, qrSize, numberSize, textSize: clamp(numberSize * 0.6, 6.5, 22) };
};

/** "62x29", as an address and a choice hold it. */
export const labelSizeKey = ({ width, height }: LabelSize) => `${width}x${height}`;

/** A label size from an address, or null for anything else. */
export const parseLabelSize = (key: string | undefined): LabelSize | null => {
  const [width, height, ...rest] = (key ?? "").split("x").map(Number);
  const parsed = labelSize.safeParse({ width, height });
  return parsed.success && rest.length === 0 ? parsed.data : null;
};

export const isUsualLabelSize = (size: LabelSize) =>
  LABEL_SIZES.some((usual) => labelSizeKey(usual) === labelSizeKey(size));
