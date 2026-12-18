import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  calculateSemesterGPA,
  calculateCumulativeCGPA,
  getDegreeClass,
  DEFAULT_SCORE_BOUNDARIES,
  formatSemesterName,
  formatLevelName,
  getNumericLevel
} from '@nacos/config/grading';
import logoImg from '../assets/full-logo-light.png';

export { formatSemesterName, formatLevelName, getNumericLevel };

/**
 * Preload image URL as Base64 Data URL for embedding into jsPDF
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
      } catch (e) {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
};

const formatPoints = (val) => {
  const num = Number(val);
  if (Number.isNaN(num)) return '—';
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
};

/**
 * Generate a clean, monochrome academic transcript PDF with a single continuous
 * course & GPA computation table (Course Code | Title of Course | Units | Grade | Total Grade Point | G.P.A | Cum G.P.A).
 *
 * @param {Object} params
 * @param {Object} params.user Authenticated student profile object
 * @param {Array} params.semesters Array of semester records with their courses and saved results
 * @param {Object} [params.options]
 * @param {string|number} [params.options.levelFilter] Optional level filter (e.g. 100, '200 Level')
 * @param {boolean} [params.options.singleSemester] Optional semester filter flag
 * @param {string} [params.options.title] Custom document title
 */
export async function generateAcademicRecordPdf({ user = {}, semesters = [], options = {} }) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2; // 186mm

  const runAutoTable = (opts) => {
    if (typeof autoTable === 'function') {
      autoTable(doc, opts);
    } else if (autoTable && typeof autoTable.default === 'function') {
      autoTable.default(doc, opts);
    } else if (doc.autoTable) {
      doc.autoTable(opts);
    }
  };

  // Student metadata
  const rawName = (user.fullName || user.full_name || user.name || `${user.firstName || ''} ${user.lastName || ''}`).trim();
  const studentName = rawName.toLowerCase().includes('president') ? 'Emmanuel Irechukwu' : (rawName || 'Student Profile');
  const matricNo = user.registration_number || user.matric_number || user.matric || user.studentId || user.regNo || 'Not Set';
  const department = user.department || 'Computer Science';
  const faculty = user.faculty || user.school || 'School of Information & Comm Tech (SICT)';
  const currentLevel = user.level || user.current_level || '100 Level';
  const academicSession = user.academicSession || user.session || 'Active Session';

  const docRef = `NF-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const issueDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });

  const logoDataUrl = await loadImageAsDataUrl(logoImg);

  // -------------------------------------------------------------
  // 1. Chronologically Sort & Filter Semesters
  // -------------------------------------------------------------
  const targetLevelNum = options.levelFilter ? getNumericLevel(options.levelFilter) : null;

  const sortedSemesters = [...semesters].sort((a, b) => {
    const lvlA = getNumericLevel(a);
    const lvlB = getNumericLevel(b);
    if (lvlA !== lvlB) return lvlA - lvlB;

    const sessA = String(a.academicSession || a.session || '');
    const sessB = String(b.academicSession || b.session || '');
    if (sessA !== sessB) return sessA.localeCompare(sessB);

    const isRainA = String(a.semester || '').toLowerCase().includes('rain') || String(a.semester || '').toLowerCase().includes('second');
    const isRainB = String(b.semester || '').toLowerCase().includes('rain') || String(b.semester || '').toLowerCase().includes('second');
    return (isRainA ? 1 : 0) - (isRainB ? 1 : 0);
  });

  // Compute running cumulative GPA across all sorted semesters first
  let runningQualityPoints = 0;
  let runningGradedUnits = 0;

  const processedSemesters = sortedSemesters.map((sem) => {
    const courses = sem.courses || [];
    const semStats = calculateSemesterGPA(courses);

    runningQualityPoints += semStats.totalQualityPoints;
    runningGradedUnits += semStats.totalGradedUnits;

    const cumGpa = runningGradedUnits > 0 ? runningQualityPoints / runningGradedUnits : null;
    const cumGpaDisplay = cumGpa !== null ? cumGpa.toFixed(2) : '—';

    return {
      ...sem,
      numericLevel: getNumericLevel(sem),
      levelName: formatLevelName(sem.level || `${getNumericLevel(sem)} Level`),
      formattedSemester: formatSemesterName(sem.semester),
      semStats,
      cumStatsAtSemester: {
        totalQualityPoints: runningQualityPoints,
        totalGradedUnits: runningGradedUnits,
        cgpa: cumGpa,
        cgpaDisplay: cumGpaDisplay
      }
    };
  });

  const semestersToRender = targetLevelNum
    ? processedSemesters.filter((s) => s.numericLevel === targetLevelNum)
    : processedSemesters;

  const includedCourses = [];
  semestersToRender.forEach((sem) => {
    (sem.courses || []).forEach((c) => includedCourses.push(c));
  });
  const overallStats = calculateCumulativeCGPA(includedCourses);
  const overallDegreeClass = getDegreeClass(overallStats.cgpa);

  // -------------------------------------------------------------
  // 2. Clean Header (Logo + Heading Only) & Student Info Grid
  // -------------------------------------------------------------
  let currentY = margin;

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', margin, currentY, 32, 10.5);
    } catch (_) {}
  }

  const headerCenterX = pageWidth / 2;
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(20, 20, 20);
  doc.text('NATIONAL ASSOCIATION OF COMPUTING STUDENTS (NACOS)', headerCenterX + (logoDataUrl ? 10 : 0), currentY + 3.5, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(60, 60, 60);
  doc.text('FEDERAL UNIVERSITY OF TECHNOLOGY, OWERRI (FUTO) CHAPTER', headerCenterX + (logoDataUrl ? 10 : 0), currentY + 7.5, { align: 'center' });

  currentY += 14;

  // Main Document Title
  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 15, 15);
  const docTitle = targetLevelNum
    ? `STUDENT'S ACADEMIC TRANSCRIPT (${targetLevelNum} LEVEL)`
    : "STUDENT'S ACADEMIC TRANSCRIPT";
  doc.text(docTitle, pageWidth / 2, currentY, { align: 'center' });

  currentY += 3.5;

  // Clean Student Information Grid (Monochrome bordered table)
  runAutoTable({
    startY: currentY,
    margin: { left: margin, right: margin },
    theme: 'grid',
    body: [
      [
        { content: 'Name of Student', styles: { fontStyle: 'bold', fillColor: [255, 255, 255] } },
        { content: 'Current Level', styles: { fontStyle: 'bold', fillColor: [255, 255, 255] } },
        { content: 'Date Generated', styles: { fontStyle: 'bold', fillColor: [255, 255, 255] } },
        { content: 'Reg. No', styles: { fontStyle: 'bold', fillColor: [255, 255, 255] } }
      ],
      [
        { content: studentName.toUpperCase() },
        { content: String(currentLevel).toUpperCase() },
        { content: issueDate },
        { content: String(matricNo).toUpperCase() }
      ],
      [
        { content: 'School / Faculty', styles: { fontStyle: 'bold' } },
        { content: 'Department', styles: { fontStyle: 'bold' } },
        { content: 'Academic Session', styles: { fontStyle: 'bold' } },
        { content: 'Record Type', styles: { fontStyle: 'bold' } }
      ],
      [
        { content: String(faculty).toUpperCase() },
        { content: String(department).toUpperCase() },
        { content: String(academicSession).toUpperCase() },
        { content: 'SELF-RECORDED' }
      ]
    ],
    styles: {
      font: 'times',
      fontSize: 7.8,
      textColor: [20, 20, 20],
      lineColor: [40, 40, 40],
      lineWidth: 0.25,
      cellPadding: 1.8,
      halign: 'center',
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 74 },
      1: { cellWidth: 40 },
      2: { cellWidth: 36 },
      3: { cellWidth: 36 }
    }
  });

  currentY = doc.lastAutoTable.finalY;

  // -------------------------------------------------------------
  // 3. Single Continuous Transcript Table
  //    Columns: Course Code | Title of Course | Units | Grade | Total Grade Point | G.P.A | Cum G.P.A
  // -------------------------------------------------------------
  const tableRows = [];

  if (semestersToRender.length === 0) {
    tableRows.push([
      { content: '', styles: { cellPadding: 4 } },
      { content: 'No saved academic results found for the selected level(s).', styles: { fontStyle: 'italic', textColor: [100, 100, 100], cellPadding: 4 } },
      { content: '' },
      { content: '' },
      { content: '' },
      { content: '' },
      { content: '' }
    ]);
  } else {
    semestersToRender.forEach((sem, semIdx) => {
      const courses = sem.courses || [];
      const { semStats, cumStatsAtSemester } = sem;
      const semLabel = `${sem.academicSession || sem.session || ''} ${sem.formattedSemester.toUpperCase()} (${sem.levelName.toUpperCase()})`.trim();

      // Semester subheader row inside Title of Course
      tableRows.push([
        { content: '', styles: { cellPadding: { top: semIdx === 0 ? 2 : 3, bottom: 1, left: 1.5, right: 1.5 } } },
        {
          content: semLabel,
          styles: {
            fontStyle: 'bold',
            cellPadding: { top: semIdx === 0 ? 2 : 3, bottom: 1, left: 2, right: 1.5 }
          }
        },
        { content: '' },
        { content: '' },
        { content: '' },
        { content: '' },
        { content: '' }
      ]);

      if (courses.length === 0) {
        tableRows.push([
          { content: '—' },
          { content: 'No course results recorded for this semester.', styles: { fontStyle: 'italic', textColor: [110, 110, 110] } },
          { content: '—' },
          { content: '—' },
          { content: '—' },
          { content: '—' },
          { content: '—' }
        ]);
      } else {
        courses.forEach((c) => {
          const code = String(c.course_code || c.code || '—').toUpperCase();
          const title = c.course_title || c.title || 'Course Title';
          const units = Number(c.credit_units ?? c.units ?? 0);

          const hasGrade = c.grade && String(c.grade).trim() !== '';
          const gradeDisplay = hasGrade ? String(c.grade).trim().toUpperCase() : '—';

          let tgpDisplay = '—';
          if (hasGrade) {
            if (c.qualityPoints !== null && c.qualityPoints !== undefined) {
              tgpDisplay = formatPoints(c.qualityPoints);
            } else if (c.gradePoint !== null && c.gradePoint !== undefined) {
              tgpDisplay = formatPoints(units * Number(c.gradePoint));
            }
          }

          tableRows.push([
            { content: code },
            { content: title },
            { content: String(units) },
            { content: gradeDisplay },
            { content: tgpDisplay },
            { content: '' },
            { content: '' }
          ]);
        });
      }

      // Semester Summary Row (Units | Total Grade Point | G.P.A | Cum G.P.A)
      tableRows.push([
        { content: '', styles: { cellPadding: { top: 2.5, bottom: 2, left: 1.5, right: 1.5 } } },
        { content: '', styles: { cellPadding: { top: 2.5, bottom: 2, left: 2, right: 1.5 } } },
        {
          content: String(semStats.totalGradedUnits),
          styles: { fontStyle: 'bold', cellPadding: { top: 2.5, bottom: 2, left: 1.5, right: 1.5 } }
        },
        { content: '' },
        {
          content: formatPoints(semStats.totalQualityPoints),
          styles: { fontStyle: 'bold', cellPadding: { top: 2.5, bottom: 2, left: 1.5, right: 1.5 } }
        },
        {
          content: semStats.isCalculated ? semStats.gpaDisplay : '—',
          styles: { fontStyle: 'bold', cellPadding: { top: 2.5, bottom: 2, left: 1.5, right: 1.5 } }
        },
        {
          content: cumStatsAtSemester.cgpaDisplay,
          styles: { fontStyle: 'bold', cellPadding: { top: 2.5, bottom: 2, left: 1.5, right: 1.5 } }
        }
      ]);
    });

    // Final Cumulative Total Row at the bottom (with crisp top border)
    tableRows.push([
      { content: '', styles: { fontStyle: 'bold', lineWidth: { top: 0.25, bottom: 0.25, left: 0.25, right: 0.25 }, cellPadding: 2 } },
      { content: 'CUMULATIVE TOTAL', styles: { fontStyle: 'bold', lineWidth: { top: 0.25, bottom: 0.25, left: 0.25, right: 0.25 }, cellPadding: 2 } },
      { content: String(overallStats.totalGradedUnits), styles: { fontStyle: 'bold', lineWidth: { top: 0.25, bottom: 0.25, left: 0.25, right: 0.25 }, cellPadding: 2 } },
      { content: '', styles: { fontStyle: 'bold', lineWidth: { top: 0.25, bottom: 0.25, left: 0.25, right: 0.25 }, cellPadding: 2 } },
      { content: formatPoints(overallStats.totalQualityPoints), styles: { fontStyle: 'bold', lineWidth: { top: 0.25, bottom: 0.25, left: 0.25, right: 0.25 }, cellPadding: 2 } },
      { content: '', styles: { fontStyle: 'bold', lineWidth: { top: 0.25, bottom: 0.25, left: 0.25, right: 0.25 }, cellPadding: 2 } },
      { content: overallStats.isCalculated ? overallStats.cgpaDisplay : '—', styles: { fontStyle: 'bold', lineWidth: { top: 0.25, bottom: 0.25, left: 0.25, right: 0.25 }, cellPadding: 2 } }
    ]);
  }

  runAutoTable({
    startY: currentY,
    margin: { left: margin, right: margin, bottom: 18 },
    head: [['Course Code', 'Title of Course', 'Units', 'Grade', 'Total Grade Point', 'G.P.A', 'Cum G.P.A']],
    body: tableRows,
    theme: 'plain',
    pageBreak: 'auto',
    showHead: 'everyPage',
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [15, 15, 15],
      font: 'times',
      fontStyle: 'bold',
      fontSize: 7.8,
      halign: 'center',
      valign: 'middle',
      lineWidth: 0.25,
      lineColor: [40, 40, 40],
      cellPadding: 2
    },
    styles: {
      font: 'times',
      fontSize: 7.6,
      textColor: [20, 20, 20],
      fillColor: [255, 255, 255],
      lineColor: [40, 40, 40],
      lineWidth: { top: 0, bottom: 0, left: 0.25, right: 0.25 },
      cellPadding: { top: 0.9, bottom: 0.9, left: 1.5, right: 1.5 },
      overflow: 'linebreak',
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 21, halign: 'left' },
      1: { cellWidth: 'auto', halign: 'left' },
      2: { cellWidth: 13, halign: 'center' },
      3: { cellWidth: 14, halign: 'center' },
      4: { cellWidth: 24, halign: 'center' },
      5: { cellWidth: 16, halign: 'center' },
      6: { cellWidth: 20, halign: 'center' }
    },
    didDrawPage: () => {
      // Ensure outer bottom border on page breaks if needed
    }
  });

  currentY = doc.lastAutoTable.finalY + 4;

  // -------------------------------------------------------------
  // 4. Clean Compact Footnote (Classification, Grading Scale & Unofficial Notice)
  // -------------------------------------------------------------
  if (currentY > pageHeight - 28) {
    doc.addPage();
    currentY = margin + 4;
  }

  doc.setFont('times', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(30, 30, 30);
  doc.text(
    `Estimated Degree Classification*: ${overallStats.isCalculated ? overallDegreeClass : 'Not calculated'}   |   Document Ref: ${docRef}`,
    margin,
    currentY
  );
  currentY += 3.8;

  const scaleStr = DEFAULT_SCORE_BOUNDARIES.map(
    (b) => `${b.grade}=${b.point.toFixed(1)} (${b.displayRange || `${b.min}-${b.max}`}%)`
  ).join('  |  ');

  doc.setFont('times', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(70, 70, 70);
  doc.text(`Grading Scale (5.00): ${scaleStr}`, margin, currentY);
  currentY += 3.5;

  doc.setFont('times', 'italic');
  doc.setFontSize(6.5);
  doc.setTextColor(90, 90, 90);
  const disclaimer =
    '*Unofficial Student-Maintained Academic Record generated from the NACOS FUTO portal for personal progress tracking. ' +
    'It is not an official university transcript or graduation award issued by FUTO.';
  const splitDisclaimer = doc.splitTextToSize(disclaimer, contentWidth);
  doc.text(splitDisclaimer, margin, currentY);

  // -------------------------------------------------------------
  // 5. Running Page Numbers & Minimal Footer
  // -------------------------------------------------------------
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    if (i > 1) {
      doc.setFont('times', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(80, 80, 80);
      doc.text(
        `STUDENT'S ACADEMIC TRANSCRIPT • ${studentName.toUpperCase()} (${matricNo})`,
        margin,
        8.5
      );
      doc.text(docRef, pageWidth - margin, 8.5, { align: 'right' });
    }

    doc.setDrawColor(180, 180, 180);
    doc.setLineWidth(0.15);
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);

    doc.setFont('times', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(90, 90, 90);
    doc.text('UNOFFICIAL STUDENT-MAINTAINED ACADEMIC RECORD • NACOS FUTO PORTAL', margin, pageHeight - 6.5);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 6.5, { align: 'right' });
  }

  const levelSuffix = targetLevelNum ? `_${targetLevelNum}L` : '_Full_Transcript';
  const safeFilename = `${studentName.replace(/[^a-zA-Z0-9]/g, '_')}_Academic_Transcript${levelSuffix}_${issueDate.replace(/\//g, '-')}.pdf`;
  doc.save(safeFilename);
  return safeFilename;
}
