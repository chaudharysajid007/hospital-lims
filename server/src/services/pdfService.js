import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { LAB } from '../config/lab.js';
import { ageText } from '../utils/age.js';

// Optional signature font. Without it the signature prints in Helvetica italic.
const SIGNATURE_FONT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../assets/fonts/GreatVibes-Regular.ttf'
);

const C = LAB.colors;

const fmt = (d) =>
  new Date(d).toLocaleString('en-GB', {
    timeZone: 'Asia/Karachi',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

const has = (n) => n !== undefined && n !== null;

const plainRange = (v) => {
  if (has(v.refLow) && has(v.refHigh)) {
    return v.refLow < 0 ? `${v.refLow} to ${v.refHigh}` : `${v.refLow} - ${v.refHigh}`;
  }
  if (has(v.refLow)) return `>= ${v.refLow}`;
  if (has(v.refHigh)) return `<= ${v.refHigh}`;
  return '-';
};

const rangeText = (v) => {
  const r = plainRange(v);
  if (v.refAge) return r === '-' ? `(${v.refAge})` : `${r} (${v.refAge})`;
  if (!v.refNote) return r;
  return r === '-' ? v.refNote : `${r} (by sex)`;
};

const flagOf = (v) => {
  // Sex-dependent range (gender "other"): the saved flag already checked both sexes
  if (v.refNote) {
    if (['low', 'high', 'normal'].includes(v.flag)) return v.flag;
    return plainRange(v) !== '-' ? 'sex' : '';
  }
  const value = Number(v.value);
  if (has(v.refLow) && value < v.refLow) return 'low';
  if (has(v.refHigh) && value > v.refHigh) return 'high';
  if (has(v.refLow) || has(v.refHigh)) return 'normal';
  return '';
};

// Reference column for one line of a mixed test
const mixedRange = (v) => {
  if (v.kind === 'number') {
    const r = plainRange(v);
    return r === '-' && v.refText ? v.refText : r;
  }
  return v.refText || '-';
};

// Everything the PDF shows, copied when a report version is created.
// The PDF is drawn from this, so later edits to results never change an old version.
export const buildSnapshot = ({ reportId, version, createdAt, patient, order, results, amendment }) => ({
  reportId,
  version,
  createdAt,
  patient: {
    name: patient.name,
    patientId: patient.patientId,
    age: patient.age,
    ageText: ageText(patient, order.createdAt),
    gender: patient.gender,
  },
  order: { orderId: order.orderId },
  amendment: amendment || null,
  tests: results.map((r) => {
    const test = { name: r.testSnapshot.name, code: r.testSnapshot.code };
    if (r.numericValues && r.numericValues.length > 0) {
      // Put parameters that were not done back in their catalog place
      const skipped = (r.notDone || []).map((n) => ({ name: n.name, unit: n.unit || '', pos: n.pos }));
      const row = (v) => ({
        name: v.name,
        value: String(v.value),
        unit: v.unit || '',
        refLow: v.refLow,
        refHigh: v.refHigh,
        refNote: v.refNote,
        refAge: v.refAge,
        range: rangeText(v),
        flag: flagOf(v),
        critical: v.critical === 'low' || v.critical === 'high' ? v.critical : undefined,
      });
      const nd = (n) => ({ name: n.name, unit: n.unit, notDone: true });
      test.rows = [];
      r.numericValues.forEach((v, k) => {
        test.rows.push(...skipped.filter((n) => n.pos === k).map(nd), row(v));
      });
      test.rows.push(...skipped.filter((n) => n.pos >= r.numericValues.length).map(nd));
    } else if (r.mixedValues && r.mixedValues.length > 0) {
      const skipped = (r.notDone || []).map((n) => ({ name: n.name, unit: n.unit || '', section: n.section || '', pos: n.pos }));
      const row = (v) => ({
        section: v.section || '',
        name: v.name,
        value: v.value,
        unit: v.unit || '',
        range: mixedRange(v),
        flag: ['low', 'high', 'normal', 'abnormal'].includes(v.flag) ? v.flag : '',
      });
      const nd = (n) => ({ section: n.section, name: n.name, unit: n.unit, notDone: true });
      test.mixed = [];
      r.mixedValues.forEach((v, k) => {
        test.mixed.push(...skipped.filter((n) => n.pos === k).map(nd), row(v));
      });
      test.mixed.push(...skipped.filter((n) => n.pos >= r.mixedValues.length).map(nd));
    } else if (r.culture && r.culture.organism) {
      test.culture = {
        organism: r.culture.organism,
        antibiotics: (r.culture.antibiotics || []).map((a) => ({ name: a.name, interpretation: a.interpretation })),
      };
    } else if (r.descriptiveValue) {
      test.descriptive = r.descriptiveValue;
      if (r.descriptiveFlag === 'abnormal') test.descriptiveAbnormal = true;
    }
    if (r.comment) test.comment = r.comment;
    return test;
  }),
});

// approvedAt: when this version was approved, or null if it is not approved yet
export const renderReportPdf = (snap, { approvedAt } = {}) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const L = 40;
    const W = doc.page.width - 80;
    const PW = doc.page.width;
    const PH = doc.page.height;
    const BOTTOM = PH - 135;
    const { patient, amendment } = snap;
    const reportLabel = `${snap.reportId} (v${snap.version})`;
    const [brandTop, ...brandRest] = LAB.name.toUpperCase().split(' ');

    // Cut text with "..." if it is wider than the space (uses the current font)
    const fit = (text, w) => {
      let s = String(text ?? '');
      if (doc.widthOfString(s) <= w) return s;
      while (s.length > 1 && doc.widthOfString(s + '...') > w) s = s.slice(0, -1);
      return s + '...';
    };

    const logo = (x, y, k) => {
      doc.save().translate(x, y).scale(k);
      doc.path('M150 30 A86 86 0 1 0 150 150').lineWidth(18).lineCap('round').stroke(C.brand);
      doc.path('M70 30 L105 30 A60 60 0 0 1 105 150 L70 150 Z').fill(C.blue);
      doc.path('M100 58 C100 58 80 88 80 104 A20 20 0 0 0 120 104 C120 88 100 58 100 58 Z').fill('#ffffff');
      doc
        .path('M150 150 L172 150 L180 134 L190 166 L198 150 L222 150')
        .lineWidth(5)
        .lineJoin('round')
        .lineCap('round')
        .stroke(C.red);
      doc.restore();
    };

    const drawHeader = () => {
      logo(L - 4, 16, 0.32);
      doc.fillColor(C.brand).font('Helvetica-Bold').fontSize(20)
        .text(brandTop, L + 88, 28, { characterSpacing: 0.5, lineBreak: false });
      doc.fillColor(C.blue).font('Helvetica').fontSize(10.5)
        .text(brandRest.join(' '), L + 89, 53, { characterSpacing: 5.5, lineBreak: false });
      doc.fillColor(C.muted).font('Helvetica').fontSize(8.5)
        .text(`${LAB.address}  |  ${LAB.phone}`, L, 28, { width: W, align: 'right' });
      doc.fillColor(C.brand).font('Helvetica-Bold').fontSize(11)
        .text('LABORATORY REPORT', L, 44, { width: W, align: 'right', characterSpacing: 1 });
      doc.rect(0, 80, PW, 4).fill(C.brand);
      doc.rect(L, 84, 70, 3).fill(C.red);

      // Patient box: the name wraps onto more lines and the box grows with it
      const y0 = 94;
      const nameW = 255;
      doc.font('Helvetica-Bold').fontSize(10);
      const nameH = doc.heightOfString(patient.name, { width: nameW });
      const row2 = y0 + 10 + 10 + Math.max(12, nameH) + 14;
      const h = row2 - y0 + 34;
      doc.roundedRect(L, y0, W, h, 6).fillAndStroke(C.grey, C.line);
      const cell = (x, y, label, value, w) => {
        doc.fillColor(C.muted).font('Helvetica').fontSize(8).text(label.toUpperCase(), x, y, { width: w });
        doc.fillColor(C.text).font('Helvetica-Bold').fontSize(10).text(value, x, y + 10, { width: w });
      };
      cell(L + 12, y0 + 10, 'Patient', patient.name, nameW);
      cell(L + 280, y0 + 10, 'Patient ID', patient.patientId, 110);
      cell(L + 400, y0 + 10, 'Order ID', snap.order.orderId, 110);
      const gender = String(patient.gender || '');
      cell(L + 12, row2, 'Age / Gender', `${patient.ageText ?? patient.age} / ${gender.charAt(0).toUpperCase()}${gender.slice(1)}`, 255);
      cell(L + 280, row2, 'Report ID', reportLabel, 110);
      cell(L + 400, row2, 'Reported', fmt(snap.createdAt), 110);
      let y = y0 + h + 10;

      if (amendment) {
        doc.fillColor(C.high).font('Helvetica-Bold').fontSize(10.5).text(
          `AMENDED REPORT: replaces version ${amendment.replaces} approved on ${fmt(amendment.approvedAt)}`,
          L, y, { width: W }
        );
        y = doc.y + 2;
        doc.font('Helvetica').fontSize(9.5);
        const reason = `Amended on ${fmt(amendment.amendedAt)}. Reason: ${amendment.reason}`;
        if (doc.bufferedPageRange().count === 1) {
          // Page 1: full reason. Later pages: one line.
          doc.text(reason, L, y, { width: W });
          y = doc.y;
        } else {
          doc.text(fit(reason, W), L, y, { width: W, lineBreak: false });
          y += 12;
        }
        doc.moveTo(L, y + 4).lineTo(L + W, y + 4).lineWidth(0.8).strokeColor(C.high).stroke();
        y += 10;
      }
      doc.fillColor(C.text);
      doc.y = y + 6;
    };

    const newPage = () => {
      doc.addPage();
      drawHeader();
    };

    const cols = [L + 8, L + 190, L + 255, L + 325, L + 435];
    const widths = [176, 60, 66, 106, 78];

    const band = (labels, at) => {
      const y = doc.y;
      doc.rect(L, y, W, 18).fill(C.brand);
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9);
      labels.forEach((t, i) => doc.text(t, at[i], y + 5, { lineBreak: false }));
      doc.y = y + 18;
    };

    const title = (name, cont) => {
      doc.fillColor(C.brand).font('Helvetica-Bold').fontSize(12)
        .text(cont ? `${name} (continued)` : name, L, doc.y, { width: W });
      doc.moveTo(L, doc.y + 2).lineTo(L + W, doc.y + 2).lineWidth(1).strokeColor(C.brand).stroke();
      doc.y += 8;
    };

    // One table row. cells: [text, color, font] per column; height grows for long text
    const tableRow = (cells, at, ws, bg, head) => {
      doc.fontSize(9.5);
      const hs = cells.map(([t, , f], i) => (t ? doc.font(f).heightOfString(String(t), { width: ws[i] }) : 0));
      const rh = Math.max(18, Math.max(...hs) + 9);
      if (doc.y + rh > BOTTOM) {
        newPage();
        head();
      }
      const y = doc.y;
      doc.rect(L, y, W, rh).fill(bg);
      cells.forEach(([t, color, f], i) => {
        if (!t) return;
        doc.fillColor(color).font(f).fontSize(9.5).text(String(t), at[i], y + 5, { width: ws[i] });
      });
      doc.y = y + rh;
    };

    const words = { S: 'Sensitive', I: 'Intermediate', R: 'Resistant' };

    drawHeader();
    snap.tests.forEach((t) => {
      const rowsNeeded = t.rows ? Math.min(t.rows.length, 3) : t.mixed ? 3 : t.culture ? Math.min(t.culture.antibiotics.length, 3) + 1 : 1;
      if (doc.y + 44 + rowsNeeded * 18 > BOTTOM) newPage();
      title(t.name);

      if (t.rows) {
        const head = () => {
          title(t.name, true);
          band(['TEST', 'RESULT', 'UNIT', 'REFERENCE', 'FLAG'], cols);
        };
        band(['TEST', 'RESULT', 'UNIT', 'REFERENCE', 'FLAG'], cols);
        t.rows.forEach((r, i) => {
          const zebra = i % 2 ? C.grey : '#ffffff';
          if (r.notDone) {
            tableRow(
              [[r.name, C.text, 'Helvetica'], ['Not done', C.muted, 'Helvetica-Oblique'], [r.unit, C.muted, 'Helvetica'], ['', C.text, 'Helvetica'], ['', C.text, 'Helvetica']],
              cols, widths, zebra, head
            );
            return;
          }
          const crit = r.critical === 'low' || r.critical === 'high';
          const hi = r.flag === 'high';
          const lo = r.flag === 'low';
          const fc = crit ? C.critical : hi ? C.high : lo ? C.low : C.text;
          const ff = crit || hi || lo ? 'Helvetica-Bold' : 'Helvetica';
          const flagText = crit
            ? `CRITICAL ${r.critical.toUpperCase()}`
            : hi ? 'HIGH' : lo ? 'LOW' : r.flag === 'normal' ? 'Normal' : r.flag === 'sex' ? 'Depends on sex' : '';
          tableRow(
            [[r.name, C.text, 'Helvetica'], [r.value, fc, ff], [r.unit, C.muted, 'Helvetica'], [r.range, C.muted, 'Helvetica'], [flagText, fc, ff]],
            cols, widths, crit ? C.criticalBg : hi ? C.highBg : lo ? C.lowBg : zebra, head
          );
        });
        doc.moveTo(L, doc.y).lineTo(L + W, doc.y).lineWidth(0.5).strokeColor(C.line).stroke();
      } else if (t.mixed) {
        // Wider result column: these values are words like "Pale yellow"
        const mc = [L + 8, L + 160, L + 300, L + 355, L + 440];
        const mw = [148, 136, 51, 81, 70];
        const labels = ['TEST', 'RESULT', 'UNIT', 'REFERENCE', 'FLAG'];
        let section = '';
        let i = 0;
        const sectionRow = () =>
          tableRow(
            [[section.toUpperCase(), C.brand, 'Helvetica-Bold'], ['', C.text, 'Helvetica'], ['', C.text, 'Helvetica'], ['', C.text, 'Helvetica'], ['', C.text, 'Helvetica']],
            mc, mw, C.brandLight, head
          );
        // On a new page: the title, the column names, and the section it is in
        function head() {
          title(t.name, true);
          band(labels, mc);
          if (section) sectionRow();
        }
        band(labels, mc);
        t.mixed.forEach((r) => {
          if (r.section && r.section !== section) {
            section = r.section;
            i = 0;
            sectionRow();
          }
          const zebra = i++ % 2 ? C.grey : '#ffffff';
          if (r.notDone) {
            tableRow(
              [[r.name, C.text, 'Helvetica'], ['Not done', C.muted, 'Helvetica-Oblique'], [r.unit, C.muted, 'Helvetica'], ['', C.text, 'Helvetica'], ['', C.text, 'Helvetica']],
              mc, mw, zebra, head
            );
            return;
          }
          const hi = r.flag === 'high';
          const lo = r.flag === 'low';
          const ab = r.flag === 'abnormal';
          const fc = hi || ab ? C.high : lo ? C.low : C.text;
          const ff = hi || lo || ab ? 'Helvetica-Bold' : 'Helvetica';
          const flagText = hi ? 'HIGH' : lo ? 'LOW' : ab ? 'ABNORMAL' : r.flag === 'normal' ? 'Normal' : '';
          tableRow(
            [[r.name, C.text, 'Helvetica'], [r.value, fc, ff], [r.unit, C.muted, 'Helvetica'], [r.range, C.muted, 'Helvetica'], [flagText, fc, ff]],
            mc, mw, hi || ab ? C.highBg : lo ? C.lowBg : zebra, head
          );
        });
        doc.moveTo(L, doc.y).lineTo(L + W, doc.y).lineWidth(0.5).strokeColor(C.line).stroke();
      } else if (t.culture) {
        doc.fillColor(C.text).font('Helvetica-Bold').fontSize(10)
          .text('Organism isolated: ', L + 8, doc.y, { continued: true, width: W - 16 })
          .font('Helvetica-Oblique').text(t.culture.organism);
        doc.y += 6;
        const at = [cols[0], cols[3]];
        const ws = [330, 160];
        if (t.culture.antibiotics.length > 0) {
          const head = () => {
            title(t.name, true);
            band(['ANTIBIOTIC', 'INTERPRETATION'], at);
          };
          band(['ANTIBIOTIC', 'INTERPRETATION'], at);
          t.culture.antibiotics.forEach((a, i) => {
            const res = a.interpretation === 'R';
            tableRow(
              [[a.name, C.text, 'Helvetica'], [`${a.interpretation}  (${words[a.interpretation] || ''})`, res ? C.high : C.text, 'Helvetica-Bold']],
              at, ws, res ? C.highBg : i % 2 ? C.grey : '#ffffff', head
            );
          });
        }
      } else if (t.descriptive) {
        doc.font('Helvetica-Bold').fontSize(10);
        const h = doc.heightOfString(`Result: ${t.descriptive}`, { width: W - 16 });
        if (doc.y + h + 6 > BOTTOM) newPage();
        if (t.descriptiveAbnormal) {
          // Not a normal answer (like Reactive or Positive): red, on a light red band
          doc.rect(L, doc.y - 3, W, h + 6).fill(C.highBg);
          doc.fillColor(C.text).font('Helvetica-Bold').text('Result: ', L + 8, doc.y, { continued: true, width: W - 16 })
            .fillColor(C.high).text(t.descriptive);
          doc.y += 3;
        } else {
          doc.fillColor(C.text).font('Helvetica-Bold').text('Result: ', L + 8, doc.y, { continued: true, width: W - 16 })
            .font('Helvetica').text(t.descriptive);
        }
      }

      if (t.comment) {
        doc.font('Helvetica-Oblique').fontSize(9);
        const text = `Comment: ${t.comment}`;
        if (doc.y + 6 + doc.heightOfString(text, { width: W - 16 }) > BOTTOM) newPage();
        doc.y += 6;
        doc.fillColor(C.muted).text(text, L + 8, doc.y, { width: W - 16 });
      }
      doc.y += 18;
    });
    if (doc.y + 14 > BOTTOM) newPage();
    doc.fillColor(C.muted).font('Helvetica').fontSize(9).text('*** End of report ***', L, doc.y, { width: W, align: 'center' });

    // Signature font: use it if the file is there and loads, otherwise Helvetica italic
    let sigFont = 'Helvetica-Oblique';
    let sigSize = 20;
    if (fs.existsSync(SIGNATURE_FONT)) {
      try {
        doc.registerFont('Signature', SIGNATURE_FONT);
        doc.font('Signature');
        sigFont = 'Signature';
        sigSize = 24;
      } catch {
        sigFont = 'Helvetica-Oblique';
      }
    }

    // Signature, note and footer on every page
    const range = doc.bufferedPageRange();
    const footer = (i) => `${reportLabel}  |  ${patient.name}  |  Page ${i + 1} of ${range.count}`;
    for (let i = 0; i < range.count; i += 1) {
      doc.switchToPage(range.start + i);
      doc.page.margins.bottom = 0;
      const sx = L + W - 200;
      doc.fillColor(C.ink).font(sigFont).fontSize(sigSize)
        .text(LAB.signature, sx, PH - 130, { width: 200, align: 'center', lineBreak: false });
      doc.moveTo(sx + 10, PH - 100).lineTo(sx + 190, PH - 100).lineWidth(0.8).strokeColor(C.brand).stroke();
      doc.fillColor(C.brand).font('Helvetica-Bold').fontSize(10)
        .text(LAB.signer, sx, PH - 94, { width: 200, align: 'center', lineBreak: false });
      doc.fillColor(C.muted).font('Helvetica').fontSize(8)
        .text(`${LAB.name}  |  ${approvedAt ? `Approved ${fmt(approvedAt)}` : 'Not approved yet'}`, sx, PH - 80, {
          width: 200,
          align: 'center',
          lineBreak: false,
        });
      doc.fontSize(7.5).text('Results relate only to the sample tested. Please correlate clinically.', L, PH - 94, {
        width: 270,
        lineBreak: false,
      });
      doc.rect(0, PH - 40, PW, 40).fill(C.brandLight);
      // A long name wraps to a second line instead of being cut
      doc.font('Helvetica').fontSize(8);
      const two = doc.heightOfString(footer(i), { width: W }) > 12;
      doc.fillColor(C.brand).text(footer(i), L, two ? PH - 30 : PH - 25, { width: W, align: 'center', height: 22 });
    }

    doc.end();
  });
