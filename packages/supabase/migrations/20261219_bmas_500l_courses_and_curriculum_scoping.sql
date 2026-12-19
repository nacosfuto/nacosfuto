-- =============================================================================
-- NACOS FUTO: BMAS 500 Level Courses & Cohort/Curriculum Scoping Migration
-- Source: Official Department of Computer Science Handbook (pp. 23–25, 50–57)
--
-- Enables multiple cohorts to have distinct course sets for the same level
-- (e.g., current 500L on BMAS in 2026/2027 vs future 500L on CCMAS in 2027/2028)
-- without overwriting historical courses or colliding with student results.
-- =============================================================================

-- 1. Add optional curriculum tag to public.courses (non-breaking)
ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS curriculum VARCHAR(30) DEFAULT 'BMAS';

-- Replace the legacy single-column UNIQUE(code) constraint (courses_code_key)
-- with a cohort-scoped unique index so different sessions/curricula can share
-- course codes (e.g. CSC 501 in 2026/2027 BMAS vs 2027/2028 CCMAS).
ALTER TABLE public.courses
  DROP CONSTRAINT IF EXISTS courses_code_key;

DROP INDEX IF EXISTS courses_code_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_courses_cohort_unique
  ON public.courses (UPPER(REPLACE(code, ' ', '')), level, semester, COALESCE(academic_session, '2026/2027'));

-- Index for fast cohort-scoped course & result lookups
CREATE INDEX IF NOT EXISTS idx_courses_level_session_curriculum
  ON public.courses (level, academic_session, curriculum);

-- 2. Seed all 23 official BMAS 500 Level courses for the current 2026/2027 cohort
--    Uses NOT EXISTS so re-running never duplicates rows or errors on existing codes.
WITH seed_500l(code, title, credit_units, semester, course_type, is_elective, prerequisites, description) AS (
  VALUES
    -- Harmattan (First Semester) Compulsory (18 units)
    ('CSC 501', 'Software Engineering', 3, 'First Semester', 'Core / Compulsory', false, 'CIT 201 or CSC 204', 'Software development process models, requirements and specifications, design methodologies, software metrics, testing and QA, maintenance, IEEE standards, SE project management, and CASE tools.'),
    ('CSC 503', 'Information Systems Management', 3, 'First Semester', 'Core / Compulsory', false, 'None', 'Organizational structures, leadership and management functions, integrated enterprise information systems, ERP, backup/recovery, IT legal and ethical issues, EDP management, and systems auditing.'),
    ('CSC 505', 'Algorithmic Techniques for Smart Systems', 2, 'First Semester', 'Core / Compulsory', false, 'None', 'AI and agents, exhaustive/heuristic/local/adversarial search, constraint satisfaction, knowledge-based systems, fuzzy logic, Bayesian networks, and dynamic Bayesian networks.'),
    ('CSC 507', 'Data Communication Systems', 2, 'First Semester', 'Core / Compulsory', false, 'None', 'Information theory, wave analysis, OSI model, multiplexing (FDM/TDM/PCM), error detection and correction, IP addressing, VPNs, routing algorithms, MPLS, ATM, and wireless LANs.'),
    ('CSC 509', 'Net-Centric Computing and Data Security', 2, 'First Semester', 'Core / Compulsory', false, 'None', 'Network system models, distributed/mobile/wireless computing, web client-server systems, hosting, network security, web programming, search engine design, and data security.'),
    ('CSC 511', 'Artificial Intelligence', 3, 'First Semester', 'Core / Compulsory', false, 'None', 'Knowledge representation, intelligent search, knowledge-based and expert systems, fuzzy systems, machine learning, genetic algorithms, neural networks, robotics, Lisp, and Prolog.'),
    ('CSC 513', 'Data Mining & Big Data Analysis', 3, 'First Semester', 'Core / Compulsory', false, 'CSC 421', 'Data warehousing and OLAP, Big Data preprocessing, data cubes, frequent patterns and association rules, classification, clustering (k-means, hierarchical, density-based), and WEKA.'),
    ('CSC 555', 'Final Year Project', 3, 'First Semester', 'Capstone Project', false, 'Completion of 100L-400L', 'Final year computer science research project initiated within the first four weeks of Harmattan Semester under an assigned supervisor.'),

    -- Harmattan (First Semester) Electives
    ('CSC 515', 'Microprocessor Architecture', 3, 'First Semester', 'Departmental Elective', true, 'None', 'Formal specifications of microprocessor functions, multi-chip processors, I/O organization, assembly language, addressing modes, DMA, interrupts, and real-time control interfacing.'),
    ('CSC 517', 'Distributed Computing Systems Design', 3, 'First Semester', 'Departmental Elective', true, 'None', 'Distributed system models, RPC/RMI, synchronization, distributed mutual exclusion, commit protocols, distributed transactions, naming, replication, fault tolerance, NFS, and network programming.'),
    ('CSC 519', 'Special Topics in Information Technology', 3, 'First Semester', 'Departmental Elective', true, 'None', 'Web server administration, CMS web development, computer forensics, IT auditing, IT project management, enterprise IS, network administration, multimedia, and disaster recovery.'),
    ('CSC 521', 'Organization of Programming Languages', 2, 'First Semester', 'Departmental Elective', true, 'None', 'Classification of high-level languages, language definition structures, data types, control/data flows, runtime considerations, interpretative languages, lexical analysis, and parsing.'),
    ('STA 513', 'Sampling Theory and Survey Methods II', 3, 'First Semester', 'Departmental Elective', true, 'None', 'Ratio, regression and difference estimation, double sampling, interpenetrating scheme, multiphase and multistage sampling, unequal-size cluster sampling, and stratified sampling.'),

    -- Rain (Second Semester) Compulsory (20 units)
    ('CSC 502', 'Formal Models of Computation', 3, 'Second Semester', 'Core / Compulsory', false, 'CSC 312', 'Formal grammars and languages, finite automata, regular expressions, pushdown automata, Turing machines, Church thesis, computability, recursive functions, and the halting problem.'),
    ('CSC 504', 'Computer Graphics and Visualization', 3, 'Second Semester', 'Core / Compulsory', false, 'None', 'Interactive graphics, 3D transformations and perspective projections, hidden-line removal, B-splines, coons patches, colour management, OpenGL/DirectX, image processing, and compression.'),
    ('CSC 506', 'Computer Networks and Communications', 3, 'Second Semester', 'Core / Compulsory', false, 'None', 'Network architectures and protocols, QoS, OSI & TCP/IP, LAN/WAN topologies, CSMA/CD, switching, routing algorithms, internetworking devices, and network performance evaluation.'),
    ('CSC 508', 'System Performance Evaluation', 3, 'Second Semester', 'Core / Compulsory', false, 'None', 'Evaluation models (CIPP, Stake, Scriven, Provus), performance modelling, discrete event simulation, verification/validation, and single-server/queuing network analysis.'),
    ('CSC 510', 'Computer Modeling and Simulation', 3, 'Second Semester', 'Core / Compulsory', false, 'None', 'Probability and decision trees, regression and time series forecasting, queuing models, inventory/scheduling systems, simulation program design, validation, SIMULA, and QSB+.'),
    ('CSC 514', 'Special Topics in Software Engineering', 3, 'Second Semester', 'Core / Compulsory', false, 'None', 'Software process improvement, re-engineering, configuration management, formal specification, cost estimation, software architecture, design patterns, reuse, and open source development.'),
    ('CSC 512', 'The Internet of Things', 2, 'Second Semester', 'Core / Compulsory', false, 'None', 'IoT architecture and protocols, cloud computing, IoT business models, blockchain/cryptocurrency fundamentals, IoT device security, privacy, big data, and predictive ML UX.'),
    ('CSC 556', 'Final Year Project', 3, 'Second Semester', 'Capstone Project', false, 'CSC 555', 'Continuation and final defense of the individual final year research project before the Department and External Examiner.'),

    -- Rain (Second Semester) Electives
    ('CSC 516', 'Cryptography Algorithms and Applications', 3, 'Second Semester', 'Departmental Elective', true, 'None', 'Symmetric/asymmetric cryptosystems, DES/AES, hash functions, MAC, RSA, primality testing, Diffie-Hellman, ElGamal, digital signatures, ECC, quantum, visual, and lattice cryptography.'),
    ('STA 502', 'Decision Theory', 3, 'Second Semester', 'Departmental Elective', true, 'None', 'Empirical/deductive knowledge, Bayesian methods, utility functions, uncertainty, prior/posterior distributions, minimax strategies, statistical inference, and game theory.')
)
INSERT INTO public.courses (
  code, title, credit_units, level, semester, academic_session, curriculum,
  course_type, is_elective, prerequisites, description
)
SELECT
  s.code, s.title, s.credit_units, '500 Level', s.semester, '2026/2027', 'BMAS',
  s.course_type, s.is_elective, s.prerequisites, s.description
FROM seed_500l s
WHERE NOT EXISTS (
  SELECT 1
  FROM public.courses c
  WHERE UPPER(REPLACE(c.code, ' ', '')) = UPPER(REPLACE(s.code, ' ', ''))
    AND c.level = '500 Level'
    AND c.semester = s.semester
    AND COALESCE(c.academic_session, '2026/2027') = '2026/2027'
);
