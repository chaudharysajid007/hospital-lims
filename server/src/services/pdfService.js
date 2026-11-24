import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import { LAB } from '../config/lab.js';

export const REPORTS_DIR = path.resolve('storage/reports');

const fmt = (d) =>
  new Date(d).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', hour12: false });

const rangeText = (v) => {
  if (v.refLow !== undefined && v.refHigh !== undefined) return `${v.refLow} - ${v.refHigh}`;
  if (v.refLow !== undefined) return `>= ${v.refLow}`;
  if (v.refHigh !== undefined) return `<= ${v.refHigh}`;
  return '-';
};

const ensureSpace = (doc, needed) => {
  if (doc.y + needed > doc.page.height - 90) doc.addPage();
};

export const generateReportPdf = ({ reportId, version, patient, order, results }) =>
  new Promise((resolve, reject) => {
    fs.mkdirSync(REPORTS_DIR, { recursive: true });
    const fileName = `${reportId}-v${version}.pdf`;
    const fullPath = path.join(REPORTS_DIR, fileName);

    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const stream = fs.createWriteStream(fullPath);
    doc.pipe(stream);
    stream.on('finish', () => resolve(fileName));
    stream.on('error', reject);

    const left = 40;
    const width = doc.page.width - 80;

    // Header
    doc.font('Helvetica-Bold').fontSize(20).text(LAB.name, { align: 'center' });
    doc.font('Helvetica').fontSize(10).text(`${LAB.address}  |  Phone: ${LAB.phone}`, { align: 'center' });
    doc.moveDown(0.5);
    doc.moveTo(left, doc.y).lineTo(left + width, doc.y).stroke();
    doc.moveDown(0.5);

    // Patient block
    doc.font('Helvetica-Bold').fontSize(12).text('LABORATORY REPORT', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10);
    const rows = [
      ['Patient', patient.name, 'Patient ID', patient.patientId],
      ['Age / Gender', `${patient.age} / ${patient.gender}`, 'Order ID', order.orderId],
      ['Report ID', `${reportId} (v${version})`, 'Generated', fmt(new Date())],
    ];
    for (const [a, b, c, d] of rows) {
      const y = doc.y;
      doc.font('Helvetica-Bold').text(`${a}:`, left, y, { width: 80, continued: false });
      doc.font('Helvetica').text(String(b), left + 80, y, { width: 170 });
      doc.font('Helvetica-Bold').text(`${c}:`, left + 270, y, { width: 80 });
      doc.font('Helvetica').text(String(d), left + 350, y, { width: 170 });
      doc.y = y + 16;
    }
    doc.moveDown(0.5);
    doc.moveTo(left, doc.y).lineTo(left + width, doc.y).stroke();
    doc.moveDown(0.5);

    // Results
    for (const r of results) {
      ensureSpace(doc, 80);
      doc.font('Helvetica-Bold').fontSize(12).text(r.testSnapshot.name, left, doc.y);
      doc.moveDown(0.3);
      doc.fontSize(10);

      if (r.numericValues && r.numericValues.length > 0) {
        const cols = [left, left + 200, left + 280, left + 340, left + 440];
        let y = doc.y;
        ['Parameter', 'Result', 'Unit', 'Reference', 'Flag'].forEach((h, i) =>
          doc.font('Helvetica-Bold').text(h, cols[i], y)
        );
        doc.y = y + 15;
        for (const v of r.numericValues) {
          ensureSpace(doc, 20);
          y = doc.y;
          const abnormal = v.flag === 'low' || v.flag === 'high';
          doc.font('Helvetica').text(v.name, cols[0], y, { width: 195 });
          doc.font(abnormal ? 'Helvetica-Bold' : 'Helvetica').text(String(v.value), cols[1], y);
          doc.font('Helvetica').text(v.unit || '', cols[2], y, { width: 55 });
          doc.text(rangeText(v), cols[3], y, { width: 95 });
          doc.font('Helvetica-Bold').text(abnormal ? v.flag.toUpperCase() : '', cols[4], y);
          doc.y = y + 15;
        }
      } else if (r.culture && r.culture.organism) {
        doc.font('Helvetica-Bold').text('Organism: ', left, doc.y, { continued: true });
        doc.font('Helvetica').text(r.culture.organism);
        const abx = r.culture.antibiotics || [];
        if (abx.length > 0) {
          doc.moveDown(0.3);
          let y = doc.y;
          doc.font('Helvetica-Bold').text('Antibiotic', left, y);
          doc.text('Result (S / I / R)', left + 300, y);
          doc.y = y + 15;
          for (const a of abx) {
            ensureSpace(doc, 20);
            y = doc.y;
            doc.font('Helvetica').text(a.name, left, y, { width: 290 });
            doc.font('Helvetica-Bold').text(a.interpretation, left + 300, y);
            doc.y = y + 15;
          }
        }
      } else if (r.descriptiveValue) {
        doc.font('Helvetica-Bold').text('Result: ', left, doc.y, { continued: true });
        doc.font('Helvetica').text(r.descriptiveValue);
      }

      if (r.comment) {
        doc.moveDown(0.3);
        doc.font('Helvetica-Oblique').text(`Comment: ${r.comment}`, left, doc.y);
      }
      doc.moveDown(1);
    }

    // Signature
    ensureSpace(doc, 70);
    doc.moveDown(2);
    doc.moveTo(left + width - 180, doc.y).lineTo(left + width, doc.y).stroke();
    doc.font('Helvetica').fontSize(10).text(LAB.signatureTitle, left + width - 180, doc.y + 4, {
      width: 180,
      align: 'center',
    });

    doc.end();
  });
