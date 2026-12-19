/**
 * Preload an image URL/asset as a PNG Data URL for embedding into jsPDF.
 */
const loadImageAsDataUrl = (src) => {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !src) {
      return resolve(null);
    }
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch (_) {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
};

/**
 * Generate an official NACOS FUTO Electra Election Results PDF.
 * Places the official NACOS FUTO letterhead on the first page AND every subsequent page.
 *
 * @param {Object} params
 * @param {Object} params.election - Election metadata ({ title, session, year, status })
 * @param {Object} params.resultsData - Results payload ({ totalBallots, resultsByPost, lastUpdated })
 * @param {string} [params.logoUrl] - Imported logo asset URL (e.g. full-logo-light.png)
 */
export async function generateElectionResultsPdf({ election = {}, resultsData = {}, logoUrl = null }) {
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
  const margin = 14;
  const contentWidth = pageWidth - margin * 2; // 182mm
  const headerBottomY = 38; // Reserved top space so every page clears the letterhead
  const footerReservedY = 18;

  const runAutoTable = (opts) => {
    if (typeof autoTable === 'function') {
      autoTable(doc, opts);
    } else if (autoTable && typeof autoTable.default === 'function') {
      autoTable.default(doc, opts);
    } else if (doc.autoTable) {
      doc.autoTable(opts);
    }
  };

  const logoDataUrl = await loadImageAsDataUrl(logoUrl);

  const electionTitle = election?.title || 'NACOS FUTO General Election';
  const electionSession = election?.session || (election?.year ? `${election.year - 1}/${election.year}` : 'Current Session');
  const electionYear = election?.year ? String(election.year) : '';
  const electionStatus = String(election?.status || 'active').toUpperCase();
  const totalBallots = Number(resultsData?.totalBallots || 0);
  const resultsByPost = Array.isArray(resultsData?.resultsByPost) ? resultsData.resultsByPost : [];

  const docRef = `NF-ELECTRA-${electionYear || 'RES'}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
  const generatedAt = new Date().toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  /**
   * Draws the official NACOS FUTO letterhead at the top of the current page.
   */
  const drawLetterhead = () => {
    let y = 10;

    // Top NACOS Green Accent Bar
    doc.setFillColor(19, 134, 1); // #138601
    doc.rect(margin, y, contentWidth, 2.5, 'F');
    y += 5.5;

    // Logo
    if (logoDataUrl) {
      try {
        doc.addImage(logoDataUrl, 'PNG', margin, y, 34, 11);
      } catch (_) {}
    }

    const textStartX = logoDataUrl ? margin + 37 : margin;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(19, 134, 1);
    doc.text('NATIONAL ASSOCIATION OF COMPUTING STUDENTS (NACOS)', textStartX, y + 3.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(40, 40, 40);
    doc.text('FEDERAL UNIVERSITY OF TECHNOLOGY, OWERRI (FUTO) CHAPTER', textStartX, y + 7.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 80, 1);
    doc.text('Electra • OFFICIAL ELECTION RESULTS REPORT', textStartX, y + 11.2);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7);
    doc.setTextColor(110, 110, 110);
    doc.text('Department of Computer Science • Electoral Commission Certified Tally', textStartX, y + 14.5);

    // Bottom divider under letterhead
    doc.setDrawColor(19, 134, 1);
    doc.setLineWidth(0.4);
    doc.line(margin, 33.5, pageWidth - margin, 33.5);
  };

  let currentY = headerBottomY;

  // 1. Election Overview Summary Card on Page 1
  doc.setFillColor(248, 250, 248);
  doc.setDrawColor(210, 225, 210);
  doc.roundedRect(margin, currentY, contentWidth, 22, 1.5, 1.5, 'FD');

  const col1X = margin + 4;
  const col2X = margin + contentWidth / 2 + 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(90, 90, 90);
  doc.text('ELECTION TITLE:', col1X, currentY + 5.5);
  doc.setFontSize(8.2);
  doc.setTextColor(20, 20, 20);
  doc.text(electionTitle.slice(0, 46), col1X + 28, currentY + 5.5);

  doc.setFontSize(7);
  doc.setTextColor(90, 90, 90);
  doc.text('SESSION / YEAR:', col1X, currentY + 11.5);
  doc.setFontSize(8);
  doc.setTextColor(20, 20, 20);
  doc.text(`${electionSession}${electionYear ? ` (${electionYear})` : ''}`, col1X + 28, currentY + 11.5);

  doc.setFontSize(7);
  doc.setTextColor(90, 90, 90);
  doc.text('REFERENCE ID:', col1X, currentY + 17.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(60, 60, 60);
  doc.text(docRef, col1X + 28, currentY + 17.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(90, 90, 90);
  doc.text('TOTAL BALLOTS:', col2X, currentY + 5.5);
  doc.setFontSize(8.5);
  doc.setTextColor(19, 134, 1);
  doc.text(totalBallots.toLocaleString(), col2X + 30, currentY + 5.5);

  doc.setFontSize(7);
  doc.setTextColor(90, 90, 90);
  doc.text('OFFICES CONTESTED:', col2X, currentY + 11.5);
  doc.setFontSize(8);
  doc.setTextColor(20, 20, 20);
  doc.text(String(resultsByPost.length), col2X + 34, currentY + 11.5);

  doc.setFontSize(7);
  doc.setTextColor(90, 90, 90);
  doc.text('ELECTION STATUS:', col2X, currentY + 17.5);
  doc.setFontSize(7.8);
  doc.setTextColor(20, 20, 20);
  doc.text(`${electionStatus} • ${generatedAt}`, col2X + 30, currentY + 17.5);

  currentY += 28;

  // 2. Results Tables per Contested Office
  if (resultsByPost.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(100, 100, 100);
    doc.text('No contested offices or vote tallies recorded for this election.', margin, currentY + 8);
    currentY += 20;
  } else {
    for (const group of resultsByPost) {
      const post = group.post || {};
      const totalVotes = Number(group.totalVotes || 0);
      const candidates = Array.isArray(group.candidates) ? group.candidates : [];

      if (currentY + 32 > pageHeight - footerReservedY) {
        doc.addPage();
        currentY = headerBottomY;
      }

      // Position Header Bar
      doc.setFillColor(240, 247, 240);
      doc.setDrawColor(19, 134, 1);
      doc.roundedRect(margin, currentY, contentWidth, 8, 1, 1, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 80, 1);
      const postHeader = `${post.title || 'Office'}${post.code ? ` (${post.code})` : ''}`;
      doc.text(postHeader, margin + 3, currentY + 5.4);

      doc.setFontSize(8);
      doc.setTextColor(40, 40, 40);
      doc.text(`${totalVotes.toLocaleString()} Total Votes`, pageWidth - margin - 3, currentY + 5.4, { align: 'right' });

      currentY += 10;

      const rows = candidates.length > 0
        ? candidates.map((c, idx) => {
            const votes = Number(c.votesCount || 0);
            const pct = Number(c.percentage || 0);
            const statusLabel = idx === 0 && votes > 0 ? 'Leading / Winner' : 'Contender';
            return [
              String(idx + 1),
              c.name || 'Candidate',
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
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 2.5,
          textColor: [30, 30, 30],
          lineColor: [220, 228, 220],
          lineWidth: 0.2
        },
        headStyles: {
          fillColor: [19, 134, 1],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 10 },
          1: { fontStyle: 'bold', cellWidth: 'auto' },
          2: { halign: 'center', cellWidth: 24 },
          3: { halign: 'right', cellWidth: 22, fontStyle: 'bold' },
          4: { halign: 'right', cellWidth: 18 },
          5: { halign: 'center', cellWidth: 34 }
        },
        didParseCell: (hookData) => {
          if (hookData.section === 'body' && hookData.row.index === 0 && candidates[0]?.votesCount > 0) {
            hookData.cell.styles.fillColor = [242, 251, 242];
            if (hookData.column.index === 5) {
              hookData.cell.styles.textColor = [19, 134, 1];
              hookData.cell.styles.fontStyle = 'bold';
            }
          }
        }
      });

      currentY = (doc.lastAutoTable?.finalY || currentY + 20) + 7;
    }
  }

  // 3. Electoral Commission Certification Block
  if (currentY + 28 > pageHeight - footerReservedY) {
    doc.addPage();
    currentY = headerBottomY;
  }

  doc.setDrawColor(200, 210, 200);
  doc.setLineWidth(0.3);
  doc.line(margin, currentY + 10, margin + 65, currentY + 10);
  doc.line(pageWidth - margin - 65, currentY + 10, pageWidth - margin, currentY + 10);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(60, 60, 60);
  doc.text('Electoral Committee Chairman', margin, currentY + 14.5);
  doc.text('Staff Adviser / Returning Officer', pageWidth - margin - 65, currentY + 14.5);

  // 4. Stamp the Official Letterhead & Footer onto EVERY page (Page 1..N)
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    drawLetterhead();

    doc.setDrawColor(220, 220, 220);
    doc.setLineWidth(0.15);
    doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(120, 120, 120);
    doc.text(
      `NACOS FUTO Electra • ${electionTitle} (${electionSession}) • Ref: ${docRef}`,
      margin,
      pageHeight - 7
    );
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 7, { align: 'right' });
  }

  const safeTitle = electionTitle.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const filename = `${safeTitle}_${electionYear || 'Results'}_Official_Results.pdf`;
  doc.save(filename);
  return filename;
}
