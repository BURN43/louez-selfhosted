import type { ComponentType, PropsWithChildren } from "react";

import {
  Document as BaseDocument,
  Page as BasePage,
  Path as BasePath,
  renderToBuffer,
  Svg as BaseSvg,
  Text as BaseText,
  View as BaseView,
} from "@react-pdf/renderer";
import qrcode from "qrcode-generator";

import type { LabelSize } from "@louez/api/contracts/printing";

import type { Locale } from "@/i18n/config";
import { A4_LABEL, A4_LABELS_PER_SHEET, getLabelLayout } from "@/lib/labels/label-layout";

import { getPdfFonts } from "./fonts";

// Cast react-pdf components to React types for TS/React 19 compatibility.
type PdfComponent = ComponentType<PropsWithChildren<Record<string, unknown>>>;
const Document = BaseDocument as unknown as PdfComponent;
const Page = BasePage as unknown as PdfComponent;
const Path = BasePath as unknown as PdfComponent;
const Svg = BaseSvg as unknown as PdfComponent;
const Text = BaseText as unknown as PdfComponent;
const View = BaseView as unknown as PdfComponent;

const mm = (value: number) => (value * 72) / 25.4;
const A4 = { width: 210, height: 297 };

/** The paper of one printer: its label, or null for A4, and its dots per inch. */
export interface PrintedPaper {
  labelSize: LabelSize | null;
  dpi: number;
}

export interface PrintedLabel {
  id: string;
  number: string;
  name: string;
  storageLocation: string | null;
  /** The unit's own address, in its QR code. */
  url: string;
}

/** Lengths in whole dots of a printer, so that no edge falls between two of them. */
const dotGrid = (dpi: number) => ({
  dots: (millimetres: number) => Math.floor((millimetres * dpi) / 25.4),
  points: (dots: number) => (dots * 72) / dpi,
});

/** Each run of dark modules as one bar. */
const drawQrCode = (url: string) => {
  const code = qrcode(0, "M");
  code.addData(url);
  code.make();
  const size = code.getModuleCount();
  let path = "";
  for (let row = 0; row < size; row += 1) {
    for (let start = 0; start < size; start += 1) {
      if (!code.isDark(row, start)) continue;
      let end = start + 1;
      while (end < size && code.isDark(row, end)) end += 1;
      path += `M${start} ${row}H${end}V${row + 1}H${start}Z`;
      start = end;
    }
  }
  return { size, path };
};

const Label = ({
  label,
  size,
  dpi,
  font,
}: {
  label: PrintedLabel;
  size: LabelSize;
  dpi: number;
  font: string;
}) => {
  const { dots, points } = dotGrid(dpi);
  const layout = getLabelLayout(size);
  const qr = drawQrCode(label.url);
  // A module is a whole number of dots: a thermal printer knows only black and white.
  const qrDots = qr.size * Math.max(1, Math.floor(dots(layout.qrSize) / qr.size));
  const qrTop = layout.isWide ? (dots(size.height) - qrDots) / 2 : dots(layout.padding);
  const qrLeft = layout.isWide ? dots(layout.padding) : (dots(size.width) - qrDots) / 2;
  const afterQr = mm(layout.padding + layout.qrSize + layout.gap);

  return (
    <>
      <Svg
        viewBox={`0 0 ${qr.size} ${qr.size}`}
        style={{
          position: "absolute",
          top: points(Math.floor(qrTop)),
          left: points(Math.floor(qrLeft)),
          width: points(qrDots),
          height: points(qrDots),
        }}
      >
        <Path d={qr.path} fill="#000000" />
      </Svg>
      <View
        style={{
          position: "absolute",
          top: layout.isWide ? 0 : afterQr,
          left: layout.isWide ? afterQr : mm(layout.padding),
          right: mm(layout.padding),
          bottom: 0,
          justifyContent: layout.isWide ? "center" : "flex-start",
          fontFamily: font,
          fontSize: layout.textSize,
        }}
      >
        <Text style={{ fontSize: layout.numberSize, fontWeight: 700 }}>{label.number}</Text>
        <Text style={{ maxLines: 2, textOverflow: "ellipsis" }}>{label.name}</Text>
        {label.storageLocation ? (
          <Text style={{ marginTop: 2, fontWeight: 700, maxLines: 2, textOverflow: "ellipsis" }}>
            {label.storageLocation}
          </Text>
        ) : null}
      </View>
    </>
  );
};

const pageSize = ({ labelSize, dpi }: PrintedPaper) => {
  if (!labelSize) return [mm(A4.width), mm(A4.height)];
  const { dots, points } = dotGrid(dpi);
  return [points(dots(labelSize.width)), points(dots(labelSize.height))];
};

/** The labels as the labels page shows them, for a printer without a dialog. */
export const renderLabelsPdf = (
  labels: PrintedLabel[],
  paper: PrintedPaper,
  locale: Locale,
): Promise<Buffer> => {
  const font = getPdfFonts(locale).regular;
  const size = paper.labelSize ?? A4_LABEL;
  const perPage = paper.labelSize ? 1 : A4_LABELS_PER_SHEET;
  const columns = paper.labelSize ? 1 : A4.width / A4_LABEL.width;
  // A label taller than its page by a hair would print a second, empty one.
  const [width, height] = paper.labelSize ? pageSize(paper) : [mm(size.width), mm(size.height)];
  const pages = Array.from({ length: Math.ceil(labels.length / perPage) }, (_, index) =>
    labels.slice(index * perPage, (index + 1) * perPage),
  );
  return renderToBuffer(
    <Document>
      {pages.map((page) => (
        <Page key={page[0].id} size={pageSize(paper)}>
          {page.map((label, index) => (
            <View
              key={label.id}
              style={{
                position: "absolute",
                top: Math.floor(index / columns) * height,
                left: (index % columns) * width,
                width,
                height,
              }}
            >
              <Label label={label} size={size} dpi={paper.dpi} font={font} />
            </View>
          ))}
        </Page>
      ))}
    </Document>,
  );
};

/** How long the line of a test page is, to hold a ruler to. */
export const testLineLength = ({ labelSize }: PrintedPaper) =>
  labelSize ? Math.floor((labelSize.width - 8) / 10) * 10 : 150;

/** A frame, to see what is cut off or shifted, and a line of a known length. */
export const renderTestPdf = (
  paper: PrintedPaper,
  texts: { title: string; line: string },
  locale: Locale,
): Promise<Buffer> => {
  const inset = mm(paper.labelSize ? 1.5 : 10);
  return renderToBuffer(
    <Document>
      <Page size={pageSize(paper)}>
        <View
          style={{
            position: "absolute",
            top: inset,
            left: inset,
            right: inset,
            bottom: inset,
            border: "1pt solid #000000",
            padding: mm(2),
            fontFamily: getPdfFonts(locale).regular,
            fontSize: 7,
          }}
        >
          <Text style={{ fontSize: 10, fontWeight: 700 }}>{texts.title}</Text>
          <View
            style={{
              width: mm(testLineLength(paper)),
              height: 1,
              marginVertical: mm(1),
              backgroundColor: "#000000",
            }}
          />
          <Text>{texts.line}</Text>
        </View>
      </Page>
    </Document>,
  );
};
