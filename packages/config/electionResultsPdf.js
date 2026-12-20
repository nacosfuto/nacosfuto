/**
 * Generate a clean, monochrome official NACOS FUTO Electra Election Results PDF.
 * Matches the crisp, text-letterhead layout and typography of the Academic Transcript PDF.
 *
 * @param {Object} params
 * @param {Object} params.election - Election metadata ({ title, session, year, status })
 * @param {Object} params.resultsData - Results payload ({ totalBallots, resultsByPost, lastUpdated })
 * @param {string} [params.logoUrl] - Unused (retained for backward compatibility; text letterhead keeps PDF crisp)
 */
export async function generateElectionResultsPdf({ election = {}, resultsData = {} }) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable')
  ]);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const headerBottomY = 30;
  const footerReservedY = 16;

  const runAutoTable = (opts) => {
    if (typeof autoTable === 'function') {
      autoTable(doc, opts);
    } else if (autoTable && typeof autoTable.default === 'function') {
      autoTable.default(doc, opts);
    } else if (doc.autoTable) {
      doc.autoTable(opts);
    }
  };

  const electionTitle = String(election?.title || 'NACOS FUTO General Election').trim();
  const electionSession = String(
    election?.session || (election?.year ? `${election.year - 1}/${election.year}` : 'Current Session')
  ).trim();
  const electionYear = election?.year ? String(election.year) : '';
  const electionStatus = String(election?.status || 'active').toUpperCase();
  const totalBallots = Number(resultsData?.totalBallots || 0);
  const resultsByPost = Array.isArray(resultsData?.resultsByPost) ? resultsData.resultsByPost : [];

  const randomSuffix =
    typeof globalThis.crypto?.getRandomValues === 'function'
      ? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(2)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase()
      : Date.now().toString(36).slice(-4).toUpperCase();
  const docRef = `NF-EL-${electionYear || 'RES'}-${randomSuffix}`;
  const generatedAt = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });

  // Helper: Draw centered monochrome text letterhead matching the Academic Transcript PDF
  const drawLetterhead = () => {
    const y = margin;

    doc.setFont('times', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 15, 15);
    doc.text('NATIONAL ASSOCIATION OF COMPUTING STUDENTS (NACOS)', pageWidth / 2, y + 3.5, { align: 'center' });

    doc.setFont('times', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(40, 40, 40);
    doc.text('FEDERAL UNIVERSITY OF TECHNOLOGY, OWERRI (FUTO) CHAPTER', pageWidth / 2, y + 8, { align: 'center' });

    doc.setFont('times', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(70, 70, 70);
    doc.text('Independent Student Electoral Commission (ISEC) — Official Election Tally', pageWidth / 2, y + 11.8, { align: 'center' });

    doc.setDrawColor(40, 40, 40);
    doc.setLineWidth(0.35);
    doc.line(margin, y + 14, pageWidth - margin, y + 14);
  };

  let currentY = headerBottomY;

  // 1. Centered Document Title
  doc.setFont('times', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 15, 15);
  doc.text('OFFICIAL ELECTION RESULTS REPORT', pageWidth / 2, currentY + 2, { align: 'center' });

  currentY += 5.5;

  // 2. Clean Monochrome Election Particulars Grid (matching Transcript Student Info Grid)
  runAutoTable({
    startY: currentY,
    margin: { top: headerBottomY, left: margin, right: margin },
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 8,
      cellPadding: { top: 2, right: 2.5, bottom: 2, left: 2.5 },
      textColor: [20, 20, 20],
      lineColor: [70, 70, 70],
      lineWidth: 0.2
    },
    body: [
      [
        { content: 'Election Title', styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
        { content: 'Session / Year', styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
        { content: 'Reference ID', styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
        { content: 'Status', styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } }
      ],
      [
        { content: electionTitle.toUpperCase() },
        { content: `${electionSession}${electionYear ? ` (${electionYear})` : ''}` },
        { content: docRef },
        { content: electionStatus }
      ],
      [
        { content: 'Total Ballots Cast', styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
        { content: 'Offices Contested', styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
        { content: 'Date Issued', styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } },
        { content: 'Department', styles: { fontStyle: 'bold', fillColor: [245, 245, 245] } }
      ],
      [
        { content: totalBallots.toLocaleString(), styles: { fontStyle: 'bold' } },
        { content: String(resultsByPost.length) },
        { content: generatedAt },
        { content: 'COMPUTER SCIENCE' }
      ]
    ]
  });

  currentY = (doc.lastAutoTable?.finalY || currentY + 26) + 7;

  // 3. Monochrome Results Tables per Contested Office
  if (resultsByPost.length === 0) {
    doc.setFont('times', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(70, 70, 70);
    doc.text('No contested offices or vote tallies recorded for this election.', margin, currentY + 6);
    currentY += 16;
  } else {
    for (const group of resultsByPost) {
      const post = group.post || {};
      const totalVotes = Number(group.totalVotes || 0);
      const candidates = Array.isArray(group.candidates) ? group.candidates : [];

      if (currentY + 28 > pageHeight - footerReservedY) {
        doc.addPage();
        currentY = headerBottomY + 2;
      }

      const postTitle = `${String(post.title || 'Office').toUpperCase()}${post.code ? ` (${post.code})` : ''}`;

      // Clean underlined office heading (no heavy colored banner)
      doc.setFont('times', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(15, 15, 15);
      doc.text(postTitle, margin, currentY + 3.5);

      doc.setFont('times', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(60, 60, 60);
      doc.text(`Total Votes: ${totalVotes.toLocaleString()}`, pageWidth - margin, currentY + 3.5, { align: 'right' });

      currentY += 5.2;

      const rows = candidates.length > 0
        ? candidates.map((c, idx) => {
            const votes = Number(c.votesCount || 0);
            const pct = Number(c.percentage || 0);
            const statusLabel = idx === 0 && votes > 0 ? 'Leading / Winner' : 'Contender';
            return [
              String(idx + 1),
              String(c.name || 'Candidate').toUpperCase(),
              c.level || '—',
              votes.toLocaleString(),
              `${pct}%`,
              statusLabel
            ];
          })
        : [['—', 'No candidates registered for this office', '—', '0', '0%', '—']];

      runAutoTable({
        startY: currentY,
        margin: { top: headerBottomY, left: margin, right: margin, bottom: footerReservedY },
        head: [['#', 'Candidate Name', 'Level', 'Votes', 'Share', 'Standing']],
        body: rows,
        theme: 'grid',
        styles: {
          font: 'times',
          fontSize: 8.2,
          cellPadding: { top: 2, right: 2.5, bottom: 2, left: 2.5 },
          textColor: [20, 20, 20],
          lineColor: [90, 90, 90],
          lineWidth: 0.2
        },
        headStyles: {
          fillColor: [240, 240, 240],
          textColor: [15, 15, 15],
          fontStyle: 'bold',
          fontSize: 8,
          lineColor: [70, 70, 70],
          lineWidth: 0.25
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 10 },
          1: { cellWidth: 'auto' },
          2: { halign: 'center', cellWidth: 24 },
          3: { halign: 'right', cellWidth: 22 },
          4: { halign: 'right', cellWidth: 18 },
          5: { halign: 'center', cellWidth: 32 }
        },
        didParseCell: (hookData) => {
          if (hookData.section === 'body' && hookData.row.index === 0 && candidates[0]?.votesCount > 0) {
            hookData.cell.styles.fillColor = [248, 248, 248];
            if (hookData.column.index === 1 || hookData.column.index === 3 || hookData.column.index === 5) {
              hookData.cell.styles.fontStyle = 'bold';
            }
          }
        }
      });

      currentY = (doc.lastAutoTable?.finalY || currentY + 18) + 6.5;
    }
  }

  // 4. Clean Monochrome Certification / Signature Block
  if (currentY + 26 > pageHeight - footerReservedY) {
    doc.addPage();
    currentY = headerBottomY + 4;
  }

  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.3);
  doc.line(margin, currentY + 11, margin + 68, currentY + 11);
  doc.line(pageWidth - margin - 68, currentY + 11, pageWidth - margin, currentY + 11);

  doc.setFont('times', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(30, 30, 30);
  doc.text('Electoral Committee Chairman', margin, currentY + 15);
  doc.text('Staff Adviser / Returning Officer', pageWidth - margin - 68, currentY + 15);

  doc.setFont('times', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(90, 90, 90);
  doc.text('Signature & Date', margin, currentY + 18.5);
  doc.text('Signature & Date', pageWidth - margin - 68, currentY + 18.5);

  // 5. Stamp Letterhead & Minimal Footer on EVERY page
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    drawLetterhead();

    doc.setDrawColor(140, 140, 140);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11);

    doc.setFont('times', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(90, 90, 90);
    doc.text(`Ref: ${docRef}  |  Issued: ${generatedAt}  |  ${electionTitle} (${electionSession})`, margin, pageHeight - 7);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 7, { align: 'right' });
  }

  const safeTitle = electionTitle.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const filename = `${safeTitle}_${electionYear || 'Results'}_Official_Results.pdf`;
  doc.save(filename);
  return filename;
}
