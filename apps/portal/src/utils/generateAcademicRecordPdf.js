import {
  calculateSemesterGPA,
  calculateCumulativeCGPA,
  getDegreeClass,
  DEFAULT_SCORE_BOUNDARIES,
  formatSemesterName,
  formatLevelName,
  getNumericLevel
} from '@nacos/config/grading';

export { formatSemesterName, formatLevelName, getNumericLevel };

const formatPoints = (val) => {
  const num = Number(val);
  if (Number.isNaN(num)) return '—';
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
};

const formatSex = (raw) => {
  if (!raw) return '—';
  const s = String(raw).trim().toUpperCase();
  if (s === 'M' || s.startsWith('MALE')) return 'MALE';
  if (s === 'F' || s.startsWith('FEMALE')) return 'FEMALE';
  return s;
};

/**
 * Generate a clean, monochrome academic transcript PDF with:
 * - Standard text letterhead (no compressed logo or heavy colors)
 * - Standard student particulars grid
 * - One academic level per page (100L on page 1, 200L on page 2, etc.)
 * - Single continuous 7-column computation table per level
 * - Grading scale & document reference below the table, and minimal footer without page numbers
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

  const runAutoTable = (opts) => {
    if (typeof autoTable === 'function') {
      autoTable(doc, opts);
    } else if (autoTable && typeof autoTable.default === 'function') {
      autoTable.default(doc, opts);
    } else if (doc.autoTable) {
      doc.autoTable(opts);
    }
  };

  // Student particulars from authenticated profile (+ photo_alt metadata fallback)
  let extraMeta = {};
  if (user.photo_alt && typeof user.photo_alt === 'string' && user.photo_alt.trim().startsWith('{')) {
    try {
      extraMeta = JSON.parse(user.photo_alt);
    } catch { /* ignore */ }
  }

  const rawName = (user.fullName || user.full_name || user.name || `${user.firstName || ''} ${user.lastName || ''}`).trim();
  const studentName = rawName.toLowerCase().includes('president') ? 'Emmanuel Irechukwu' : (rawName || 'Student Profile');
  const matricNo = user.registration_number || user.matric_number || user.matric || user.studentId || user.regNo || '—';
  const sex = formatSex(user.gender || user.sex || extraMeta.gender);
  const dob = user.dobFormatted || user.date_of_birth || user.dob || extraMeta.dob || '—';
  const nationality = (user.nationality || extraMeta.nationality || 'NIGERIAN').toUpperCase();
  const stateOfOrigin = (user.state_of_origin || user.stateOfOrigin || extraMeta.state_of_origin || user.state || '—').toUpperCase();
  const dateOfEntry = user.date_of_entry || user.dateOfEntry || extraMeta.date_of_entry || (user.admission_year ? `${user.admission_year}/${Number(user.admission_year) + 1}` : (user.entry_year || user.entrySession || '—'));
  const modeOfEntry = (user.mode_of_entry || user.modeOfEntry || extraMeta.mode_of_entry || 'UTME').toUpperCase();
  const department = (user.department || user.dept || 'Computer Science').toUpperCase();
  const faculty = (user.faculty || user.school || 'SCHOOL OF INFORMATION & COMM TECH').toUpperCase();

  const randomSuffix =
    typeof globalThis.crypto?.getRandomValues === 'function'
      ? Array.from(globalThis.crypto.getRandomValues(new Uint8Array(3)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase()
      : Date.now().toString(36).slice(-4).toUpperCase();
  const docRef = `NF-${Date.now().toString(36).toUpperCase()}-${randomSuffix}`;
  const issueDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });

  // -------------------------------------------------------------
  // 1. Chronologically Sort & Compute Running Cumulative Stats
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

  // Group into ordered levels (100, 200, 300, ...) -> one page per level
  const levelGroupsMap = new Map();
  for (const sem of semestersToRender) {
    const lvlNum = sem.numericLevel;
    if (!levelGroupsMap.has(lvlNum)) {
      levelGroupsMap.set(lvlNum, {
        levelNum: lvlNum,
        levelName: sem.levelName,
        semesters: []
      });
    }
    levelGroupsMap.get(lvlNum).semesters.push(sem);
  }

  const orderedLevels = Array.from(levelGroupsMap.keys()).sort((a, b) => a - b);

  // Overall Cumulative Stats across all included records (for final Degree Classification)
  const includedCourses = [];
  semestersToRender.forEach((sem) => {
    (sem.courses || []).forEach((c) => includedCourses.push(c));
  });
  const overallStats = calculateCumulativeCGPA(includedCourses);
  const overallDegreeClass = getDegreeClass(overallStats.cgpa);

  const scaleStr = DEFAULT_SCORE_BOUNDARIES.map(
    (b) => `${b.grade}=${b.point.toFixed(1)} (${b.displayRange || `${b.min}-${b.max}`}%)`
  ).join('  |  ');

  // Helper: Draw standard monochrome letterhead & student particulars grid for a level page
  const drawPageHeaderAndStudentGrid = () => {
    let y = margin;

    // Standard centered letterhead (no compressed logo, no heavy colors)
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
    doc.text('Student-Maintained Academic Record Portal', pageWidth / 2, y + 11.8, { align: 'center' });

    doc.setDrawColor(40, 40, 40);
    doc.setLineWidth(0.35);
    doc.line(margin, y + 14, pageWidth - margin, y + 14);

    y += 19;

    // Document Title
    doc.setFont('times', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(15, 15, 15);
    doc.text("STUDENT'S ACADEMIC TRANSCRIPT", pageWidth / 2, y, { align: 'center' });

    y += 3;

    // Standard Student Information Grid (matching reference layout, without Level row)
    runAutoTable({
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      body: [
        [
          { content: 'Name of Student', styles: { fontStyle: 'bold' } },
          { content: 'Sex', styles: { fontStyle: 'bold' } },
          { content: 'Date of Birth', styles: { fontStyle: 'bold' } },
          { content: 'Reg. No', styles: { fontStyle: 'bold' } }
        ],
        [
          { content: studentName.toUpperCase() },
          { content: sex },
          { content: String(dob).toUpperCase() },
          { content: String(matricNo).toUpperCase() }
        ],
        [
          { content: 'Nationality', styles: { fontStyle: 'bold' } },
          { content: 'State of Origin', styles: { fontStyle: 'bold' } },
          { content: 'Date of Entry', styles: { fontStyle: 'bold' } },
          { content: 'Mode of Entry', styles: { fontStyle: 'bold' } }
        ],
        [
          { content: nationality },
          { content: stateOfOrigin },
          { content: String(dateOfEntry).toUpperCase() },
          { content: modeOfEntry }
        ],
        [
          { content: 'School', styles: { fontStyle: 'bold' } },
          { content: 'Department:', styles: { fontStyle: 'bold' } },
          { content: department, colSpan: 2 }
        ],
        [
          { content: faculty },
          { content: '' },
          { content: '', colSpan: 2 }
        ]
      ],
      styles: {
        font: 'times',
        fontSize: 7.6,
        textColor: [20, 20, 20],
        fillColor: [255, 255, 255],
        lineColor: [40, 40, 40],
        lineWidth: 0.25,
        cellPadding: 1.4,
        halign: 'center',
        valign: 'middle'
      },
      columnStyles: {
        0: { cellWidth: 78 },
        1: { cellWidth: 30 },
        2: { cellWidth: 42 },
        3: { cellWidth: 36 }
      }
    });

    return doc.lastAutoTable.finalY;
  };

  // Helper: Draw minimal bottom footer without page numbers
  const drawMinimalFooter = () => {
    doc.setDrawColor(160, 160, 160);
    doc.setLineWidth(0.15);
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);

    doc.setFont('times', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(90, 90, 90);
    doc.text('UNOFFICIAL STUDENT-MAINTAINED ACADEMIC RECORD • NACOS FUTO PORTAL', margin, pageHeight - 6.5);
  };

  // -------------------------------------------------------------
  // 2. Render One Page Per Academic Level
  // -------------------------------------------------------------
  if (orderedLevels.length === 0) {
    let currentY = drawPageHeaderAndStudentGrid();

    runAutoTable({
      startY: currentY,
      margin: { left: margin, right: margin, bottom: 16 },
      head: [['Course Code', 'Title of Course', 'Units', 'Grade', 'Total Grade Point', 'G.P.A', 'Cum G.P.A']],
      body: [[
        { content: '' },
        { content: 'No saved academic results found for the selected level(s).', styles: { fontStyle: 'italic', textColor: [100, 100, 100], cellPadding: 4 } },
        { content: '' },
        { content: '' },
        { content: '' },
        { content: '' },
        { content: '' }
      ]],
      theme: 'plain',
      headStyles: {
        fillColor: [255, 255, 255],
        textColor: [15, 15, 15],
        font: 'times',
        fontStyle: 'bold',
        fontSize: 7.6,
        halign: 'center',
        lineWidth: 0.25,
        lineColor: [40, 40, 40],
        cellPadding: 1.6
      },
      styles: {
        font: 'times',
        fontSize: 7.4,
        textColor: [20, 20, 20],
        lineColor: [40, 40, 40],
        lineWidth: 0.25
      },
      columnStyles: {
        0: { cellWidth: 21, halign: 'left' },
        1: { cellWidth: 'auto', halign: 'left' },
        2: { cellWidth: 13, halign: 'center' },
        3: { cellWidth: 14, halign: 'center' },
        4: { cellWidth: 24, halign: 'center' },
        5: { cellWidth: 16, halign: 'center' },
        6: { cellWidth: 20, halign: 'center' }
      }
    });

    currentY = doc.lastAutoTable.finalY + 4;
    doc.setFont('times', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(30, 30, 30);
    doc.text(`Document Ref: ${docRef}`, margin, currentY);
    currentY += 3.8;
    doc.setFont('times', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(60, 60, 60);
    doc.text(`Grading Scale (5.00): ${scaleStr}`, margin, currentY);

    drawMinimalFooter();
  } else {
    orderedLevels.forEach((lvlNum, levelIdx) => {
      if (levelIdx > 0) {
        doc.addPage();
      }

      const lvlGroup = levelGroupsMap.get(lvlNum);
      const lvlSemesters = lvlGroup.semesters;
      const isLastLevel = levelIdx === orderedLevels.length - 1;

      let currentY = drawPageHeaderAndStudentGrid();

      // Build table rows for ONLY this level's semesters
      const tableRows = [];
      let lvlGradedUnits = 0;
      let lvlQualityPoints = 0;

      lvlSemesters.forEach((sem, semIdx) => {
        const courses = sem.courses || [];
        const { semStats, cumStatsAtSemester } = sem;
        lvlGradedUnits += semStats.totalGradedUnits;
        lvlQualityPoints += semStats.totalQualityPoints;

        const semLabel = `${sem.academicSession || sem.session || ''} ${sem.formattedSemester.toUpperCase()}`.trim();

        // Semester subheader row inside Title of Course
        tableRows.push([
          { content: '', styles: { cellPadding: { top: semIdx === 0 ? 1.5 : 2.5, bottom: 0.8, left: 1.5, right: 1.5 } } },
          {
            content: semLabel,
            styles: {
              fontStyle: 'bold',
              cellPadding: { top: semIdx === 0 ? 1.5 : 2.5, bottom: 0.8, left: 2, right: 1.5 }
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

        // Semester Summary Row
        tableRows.push([
          { content: '', styles: { cellPadding: { top: 2, bottom: 1.5, left: 1.5, right: 1.5 } } },
          { content: '', styles: { cellPadding: { top: 2, bottom: 1.5, left: 2, right: 1.5 } } },
          {
            content: String(semStats.totalGradedUnits),
            styles: { fontStyle: 'bold', cellPadding: { top: 2, bottom: 1.5, left: 1.5, right: 1.5 } }
          },
          { content: '' },
          {
            content: formatPoints(semStats.totalQualityPoints),
            styles: { fontStyle: 'bold', cellPadding: { top: 2, bottom: 1.5, left: 1.5, right: 1.5 } }
          },
          {
            content: semStats.isCalculated ? semStats.gpaDisplay : '—',
            styles: { fontStyle: 'bold', cellPadding: { top: 2, bottom: 1.5, left: 1.5, right: 1.5 } }
          },
          {
            content: cumStatsAtSemester.cgpaDisplay,
            styles: { fontStyle: 'bold', cellPadding: { top: 2, bottom: 1.5, left: 1.5, right: 1.5 } }
          }
        ]);
      });

      // Bottom Total Row for this Level Page (Cumulative up to this level)
      const lastSemOfLevel = lvlSemesters[lvlSemesters.length - 1];
      const cumAtEndOfLevel = lastSemOfLevel?.cumStatsAtSemester;
      const cumUnitsToDisplay = cumAtEndOfLevel ? cumAtEndOfLevel.totalGradedUnits : lvlGradedUnits;
      const cumQPToDisplay = cumAtEndOfLevel ? cumAtEndOfLevel.totalQualityPoints : lvlQualityPoints;
      const cumGpaToDisplay = cumAtEndOfLevel ? cumAtEndOfLevel.cgpaDisplay : '—';

      tableRows.push([
        { content: '', styles: { fontStyle: 'bold', lineWidth: 0.25, cellPadding: 1.6 } },
        { content: `${lvlGroup.levelName.toUpperCase()} / CUMULATIVE TOTAL`, styles: { fontStyle: 'bold', lineWidth: 0.25, cellPadding: 1.6 } },
        { content: String(cumUnitsToDisplay), styles: { fontStyle: 'bold', lineWidth: 0.25, cellPadding: 1.6 } },
        { content: '', styles: { fontStyle: 'bold', lineWidth: 0.25, cellPadding: 1.6 } },
        { content: formatPoints(cumQPToDisplay), styles: { fontStyle: 'bold', lineWidth: 0.25, cellPadding: 1.6 } },
        { content: '', styles: { fontStyle: 'bold', lineWidth: 0.25, cellPadding: 1.6 } },
        { content: cumGpaToDisplay, styles: { fontStyle: 'bold', lineWidth: 0.25, cellPadding: 1.6 } }
      ]);

      runAutoTable({
        startY: currentY,
        margin: { left: margin, right: margin, bottom: 20 },
        head: [['Course Code', 'Title of Course', 'Units', 'Grade', 'Total Grade Point', 'G.P.A', 'Cum G.P.A']],
        body: tableRows,
        theme: 'plain',
        pageBreak: 'avoid',
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: [15, 15, 15],
          font: 'times',
          fontStyle: 'bold',
          fontSize: 7.5,
          halign: 'center',
          valign: 'middle',
          lineWidth: 0.25,
          lineColor: [40, 40, 40],
          cellPadding: 1.6
        },
        styles: {
          font: 'times',
          fontSize: 7.3,
          textColor: [20, 20, 20],
          fillColor: [255, 255, 255],
          lineColor: [40, 40, 40],
          lineWidth: { top: 0, bottom: 0, left: 0.25, right: 0.25 },
          cellPadding: { top: 0.75, bottom: 0.75, left: 1.5, right: 1.5 },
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
        }
      });

      currentY = doc.lastAutoTable.finalY + 3.8;

      // Document Ref + Degree Classification (only when all semesters are computed on the final page)
      doc.setFont('times', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(25, 25, 25);
      if (isLastLevel && overallStats.isCalculated) {
        doc.text(
          `Degree Classification: ${overallDegreeClass}   |   Document Ref: ${docRef}`,
          margin,
          currentY
        );
      } else {
        doc.text(`Document Ref: ${docRef}`, margin, currentY);
      }

      currentY += 3.6;

      // Only the Grading Scale line under the table (no extra disclaimer paragraph)
      doc.setFont('times', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(60, 60, 60);
      doc.text(`Grading Scale (5.00): ${scaleStr}`, margin, currentY);

      drawMinimalFooter();
    });
  }

  const levelSuffix = targetLevelNum ? `_${targetLevelNum}L` : '_Full_Transcript';
  const safeFilename = `${studentName.replace(/[^a-zA-Z0-9]/g, '_')}_Academic_Transcript${levelSuffix}_${issueDate.replace(/\//g, '-')}.pdf`;
  doc.save(safeFilename);
  return safeFilename;
}
