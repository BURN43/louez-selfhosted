import assert from "node:assert/strict";
import { test } from "node:test";

import { renderLabelsPdf, renderTestPdf, testLineLength } from "./print-documents";

const label = (id: number) => ({
  id: String(id),
  number: `ANH-${String(id).padStart(4, "0")}`,
  name: "Kippanhänger mit einem sehr langen Namen, der nicht auf zwei Zeilen passt, 2000 kg",
  storageLocation: "Regal 3, Halle B",
  url: `https://example.com/u/${id}`,
});
const labels = (count: number) => Array.from({ length: count }, (_, index) => label(index + 1));

/** Each page's size in whole millimetres, as the PDF itself states it. */
const pageSizes = (pdf: Buffer) =>
  [...pdf.toString("latin1").matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((box) =>
    [box[1], box[2]].map((points) => Math.round((Number(points) * 25.4) / 72)),
  );

const roll = (width: number, height: number, dpi = 203) => ({ labelSize: { width, height }, dpi });
const A4 = { labelSize: null, dpi: 600 };

test("one page per label on a roll, 24 labels on an A4 sheet", async () => {
  assert.deepEqual(pageSizes(await renderLabelsPdf(labels(2), roll(62, 29), "de")), [
    [62, 29],
    [62, 29],
  ]);
  // A tall label: the code above, the words below.
  assert.deepEqual(pageSizes(await renderLabelsPdf(labels(1), roll(100, 150), "de")), [[100, 150]]);
  assert.deepEqual(pageSizes(await renderLabelsPdf(labels(24), A4, "de")), [[210, 297]]);
  assert.equal(pageSizes(await renderLabelsPdf(labels(25), A4, "de")).length, 2);
});

test("a label is a whole number of the printer's dots", async () => {
  for (const dpi of [203, 300]) {
    const pdf = await renderLabelsPdf(labels(1), roll(57, 32, dpi), "de");
    const [, width, height] =
      /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(pdf.toString("latin1")) ?? [];
    for (const side of [width, height]) {
      const dots = (Number(side) * dpi) / 72;
      assert.ok(Math.abs(dots - Math.round(dots)) < 0.02, `${dots} dots`);
    }
  }
});

test("a test page has the size of its paper", async () => {
  const texts = { title: "Test", line: "50 mm" };
  assert.deepEqual(pageSizes(await renderTestPdf(roll(62, 29), texts, "de")), [[62, 29]]);
  assert.deepEqual(pageSizes(await renderTestPdf(A4, texts, "de")), [[210, 297]]);
  assert.equal(testLineLength(roll(62, 29)), 50);
});
