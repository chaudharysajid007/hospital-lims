import PDFDocument from 'pdfkit';
import path from 'path';
import { LAB } from '../config/lab.js';

export const REPORTS_DIR = path.resolve('storage/reports');

const fmt = (d) =>
  new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', hour12: false });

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
  if (!v.refNote) return r;
  return r === '-' ? v.refNote : `${r} (by sex)`;
};

const flagOf = (v) => {
  // Sex-dependent range (gender "other"): the saved flag already checked both sexes
  if (v.refNote) return v.flag || 'none';
  const value = Number(v.value);
  if (has(v.refLow) && value < v.refLow) return 'low';
  if (has(v.refHigh) && value > v.refHigh) return 'high';
  if (has(v.refLow) || has(v.refHigh)) return 'normal';
  return 'none';
};

export const generateReportPdf = ({ reportId, version, patient, order, results, amendment }) =>
  new Promise((resolve, reject) => {
    const fileName = `${reportId}-v${version}.pdf`;
    const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve({ fileName, buffer: Buffer.concat(chunks) }));
    doc.on('error', reject);

    const left = 40;
    const width = doc.page.width - 80;
    const bottomLimit = doc.page.height - 120;
    const generated = fmt(new Date());

    // Cut text with "..." if it is wider than the space (uses the current font)
    const fit = (text, w) => {
      let s = String(text ?? '');
      if (doc.widthOfString(s) <= w) return s;
      while (s.length > 1 && doc.widthOfString(s + '...') > w) s = s.slice(0, -1);
      return s + '...';
    };

    const drawHeader = () => {
      doc.font('Helvetica-Bold').fontSize(20).text(LAB.name, left, 40, { width, align: 'center' });
      doc
        .font('Helvetica')
        .fontSize(10)
        .text(`${LAB.address}  |  Phone: ${LAB.phone}`, left, 66, { width, align: 'center' });
      doc.moveTo(left, 84).lineTo(left + width, 84).stroke();
      doc.font('Helvetica-Bold').fontSize(12).text('LABORATORY REPORT', left, 92, { width, align: 'center' });

      const rows = [
        ['Patient', patient.name, 'Patient ID', patient.patientId],
        ['Age / Gender', `${patient.age} / ${patient.gender}`, 'Order ID', order.orderId],
        ['Report ID', `${reportId} (v${version})`, 'Generated', generated],
      ];
      let y = 112;
      doc.fontSize(10);
      for (const [a, b, c, d] of rows) {
        doc.font('Helvetica-Bold').text(`${a}:`, left, y, { width: 80, lineBreak: false });
        doc.font('Helvetica').text(fit(b, 175), left + 80, y, { width: 180, lineBreak: false });
        doc.font('Helvetica-Bold').text(`${c}:`, left + 270, y, { width: 80, lineBreak: false });
        doc.font('Helvetica').text(fit(d, 165), left + 350, y, { width: 170, lineBreak: false });
        y += 16;
      }
      doc.moveTo(left, y + 4).lineTo(left + width, y + 4).stroke();
      y += 12;

      if (amendment) {
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#b91c1c');
        doc.text(
          `AMENDED REPORT: replaces version ${amendment.replaces} approved on ${fmt(amendment.approvedAt)}`,
          left, y, { width, lineBreak: false }
        );
        y += 15;
        doc.font('Helvetica').fontSize(10);
        const reason = `Amended on ${fmt(amendment.amendedAt)}. Reason: ${amendment.reason}`;
        if (doc.bufferedPageRange().count === 1) {
          // Page 1: full reason. Later pages: one line.
          doc.text(reason, left, y, { width });
          y = doc.y + 2;
        } else {
          doc.text(fit(reason, width), left, y, { width, lineBreak: false });
          y += 14;
        }
        doc.fillColor('black');
        doc.moveTo(left, y + 2).lineTo(left + width, y + 2).stroke();
        y += 8;
      }
      doc.y = y + 6;
    };

    const newPage = () => {
      doc.addPage();
      drawHeader();
    };

    const ensureSpace = (needed) => {
      if (doc.y + needed > bottomLimit) newPage();
    };

    results.forEach((r, index) => {
      if (index === 0) drawHeader();
      else newPage();

      doc.font('Helvetica-Bold').fontSize(14).text(r.testSnapshot.name, left, doc.y);
      doc.moveDown(0.5);
      doc.fontSize(10);

      if (r.numericValues && r.numericValues.length > 0) {
        const cols = [left, left + 200, left + 280, left + 340, left + 440];
        const heading = () => {
          const y = doc.y;
          ['Parameter', 'Result', 'Unit', 'Reference', 'Flag'].forEach((h, i) =>
            doc.font('Helvetica-Bold').text(h, cols[i], y, { lineBreak: false })
          );
          doc.y = y + 16;
        };
        heading();
        // Put parameters that were not done back in their catalog place
        const skipped = (r.notDone || []).map((n) => ({ name: n.name, unit: n.unit, pos: n.pos, notDone: true }));
        const rows = [];
        r.numericValues.forEach((v, k) => rows.push(...skipped.filter((n) => n.pos === k), v));
        rows.push(...skipped.filter((n) => n.pos >= r.numericValues.length));
        for (const v of rows) {
          if (doc.y + 20 > bottomLimit) {
            newPage();
            heading();
          }
          const y = doc.y;
          if (v.notDone) {
            doc.font('Helvetica').text(fit(v.name, 190), cols[0], y, { width: 195, lineBreak: false });
            doc.text('Not done', cols[1], y, { lineBreak: false });
            doc.text(v.unit || '', cols[2], y, { width: 55, lineBreak: false });
            doc.y = y + 16;
            continue;
          }
          const flag = flagOf(v);
          const abnormal = flag === 'low' || flag === 'high';
          doc.font('Helvetica').text(fit(v.name, 190), cols[0], y, { width: 195, lineBreak: false });
          doc.font(abnormal ? 'Helvetica-Bold' : 'Helvetica').text(String(v.value), cols[1], y, { lineBreak: false });
          doc.font('Helvetica').text(v.unit || '', cols[2], y, { width: 55, lineBreak: false });
          doc.text(fit(rangeText(v), 92), cols[3], y, { width: 95, lineBreak: false });
          doc
            .font(abnormal ? 'Helvetica-Bold' : 'Helvetica')
            .text(
              flag === 'high' ? 'HIGH' : flag === 'low' ? 'LOW' : flag === 'normal' ? 'Normal'
                : v.refNote && plainRange(v) !== '-' ? 'Depends on sex' : '',
              cols[4],
              y,
              { lineBreak: false }
            );
          doc.y = y + 16;
        }
      } else if (r.culture && r.culture.organism) {
        doc.font('Helvetica-Bold').text('Organism: ', left, doc.y, { continued: true });
        doc.font('Helvetica').text(r.culture.organism);
        const abx = r.culture.antibiotics || [];
        if (abx.length > 0) {
          doc.moveDown(0.5);
          const heading = () => {
            const y = doc.y;
            doc.font('Helvetica-Bold').text('Antibiotic', left, y, { lineBreak: false });
            doc.text('Result (S / I / R)', left + 300, y, { lineBreak: false });
            doc.y = y + 16;
          };
          heading();
          for (const a of abx) {
            if (doc.y + 20 > bottomLimit) {
              newPage();
              heading();
            }
            const y = doc.y;
            doc.font('Helvetica').text(a.name, left, y, { width: 290, lineBreak: false });
            doc.font('Helvetica-Bold').text(a.interpretation, left + 300, y, { lineBreak: false });
            doc.y = y + 16;
          }
        }
      } else if (r.descriptiveValue) {
        doc.font('Helvetica-Bold').text('Result: ', left, doc.y, { continued: true });
        doc.font('Helvetica').text(r.descriptiveValue);
      }

      if (r.comment) {
        ensureSpace(40);
        doc.moveDown(0.5);
        doc.font('Helvetica-Oblique').text(`Comment: ${r.comment}`, left, doc.y, { width });
      }
    });

    // Signature and page numbers on every page
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      doc.page.margins.bottom = 0;
      const h = doc.page.height;

      doc.moveTo(left + width - 180, h - 90).lineTo(left + width, h - 90).stroke();
      doc
        .font('Helvetica')
        .fontSize(10)
        .text(LAB.signatureTitle, left + width - 180, h - 84, { width: 180, align: 'center', lineBreak: false });

      doc
        .fontSize(8)
        .text(`${reportId} (v${version})  |  ${patient.name}  |  Page ${i + 1} of ${range.count}`, left, h - 40, {
          width,
          align: 'center',
          lineBreak: false,
        });
    }

    doc.end();
  });