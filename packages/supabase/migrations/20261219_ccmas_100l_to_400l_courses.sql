-- =============================================================================
-- NACOS FUTO: Official CCMAS 100L–400L Courses Migration (Course Management)
-- Source: May 2024 Undergraduate Student Handbook (CCMAS, pp. 21–24)
--
-- Scope:
--   - Adds ONLY 100 Level through 400 Level CCMAS courses (does NOT touch 500 Level).
--   - Tagged with academic_session = '2026/2027', curriculum = 'CCMAS'.
--   - Strictly idempotent: skips any course already existing for the same
--     (normalized code, level, semester, academic_session) — zero duplicates.
-- =============================================================================

ALTER TABLE public.courses
  ADD COLUMN IF NOT EXISTS curriculum VARCHAR(30) DEFAULT 'BMAS';

ALTER TABLE public.courses
  DROP CONSTRAINT IF EXISTS courses_code_key;

DROP INDEX IF EXISTS courses_code_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_courses_cohort_unique
  ON public.courses (UPPER(REPLACE(code, ' ', '')), level, semester, COALESCE(academic_session, '2026/2027'));

WITH seed_ccmas(code, title, credit_units, level, semester, course_type, is_elective, prerequisites, description) AS (
  VALUES
    -- =========================================================================
    -- 100 LEVEL — FIRST SEMESTER (HARMATTAN)
    -- =========================================================================
    ('COS 101', 'Introduction to Computing Sciences', 3, '100 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Brief history of computing, basic components of computer systems, hardware/software/humanware, information processing, Internet applications, computing disciplines, and practical computing lab work.'),
    ('MTH 101', 'Elementary Mathematics I', 2, '100 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Algebra, number systems, indices, surds, logarithms, polynomials, inequalities, sequences, series, complex numbers, trigonometry, limits, continuity, differentiation, and applications.'),
    ('GST 111', 'Communication in English', 2, '100 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Academic reading, listening, note-taking, vocabulary development, comprehension, grammar, and effective written and spoken English communication skills.'),
    ('PHY 101', 'General Physics I', 2, '100 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Mechanics, space and time, kinematics, Newton laws, work/energy/momentum, rigid bodies, elasticity, fluid mechanics, thermal physics, and kinetic theory.'),
    ('PHY 107', 'General Practical Physics I', 1, '100 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Introductory laboratory experiments covering qualitative measurements, error analysis, graphical representation, and foundational mechanics/thermal physics techniques.'),
    ('CHM 101', 'General Chemistry I', 2, '100 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Chemical reactions and stoichiometry, atomic structure, periodic classification, bonding, solids, redox, equilibrium, electrochemistry, kinetics, thermodynamics, and metal extraction.'),
    ('CHM 107', 'General Chemistry Practical I', 1, '100 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Laboratory exercises in volumetric analysis, qualitative inorganic analysis, stoichiometry, and foundational experimental chemistry safety and techniques.'),
    ('STA 111', 'Descriptive Statistics', 3, '100 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Statistical data collection, frequency distributions, graphical displays, measures of central tendency and dispersion, skewness, kurtosis, and exploratory data analysis.'),
    ('GST 103', 'Humanities', 1, '100 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Foundations of humanities, literature, philosophy, ethics, African history, arts, culture, and government policy awareness.'),
    ('IGB 101', 'Introduction to Igbo Grammar, Composition and Comprehension', 1, '100 Level', 'First Semester', 'Departmental Elective', true, 'None', 'Basic listening, speaking, reading, and writing skills in standard Igbo using the approved 1961 orthography.'),
    ('FRN 101', 'Communication in French I', 1, '100 Level', 'First Semester', 'Departmental Elective', true, 'None', 'Fundamentals of French language including greetings, alphabet, pronunciation, accents, articles, basic verbs, and everyday communication.'),

    -- =========================================================================
    -- 100 LEVEL — SECOND SEMESTER (RAIN)
    -- =========================================================================
    ('COS 102', 'Problem Solving', 3, '100 Level', 'Second Semester', 'Core / Compulsory', false, 'COS 101', 'Computing problem-solving strategies, algorithms, pseudocode, flowcharts, decision trees, problem decomposition, and implementation using C/Python.'),
    ('MTH 102', 'Elementary Mathematics II', 2, '100 Level', 'Second Semester', 'Core / Compulsory', false, 'MTH 101', 'Calculus, transcendental functions, differential equations, plane analytic geometry, vectors, matrix algebra, determinants, and plane transformations.'),
    ('GST 102', 'Communication in English II', 2, '100 Level', 'Second Semester', 'Core / Compulsory', false, 'GST 111', 'Second-stage library research, paragraph and essay development, technical report writing, business correspondence, referencing, and mechanics.'),
    ('PHY 102', 'General Physics II', 2, '100 Level', 'Second Semester', 'Core / Compulsory', false, 'PHY 101', 'Electricity, electrostatics, Gauss law, circuits, capacitance, magnetism, Ampere and Faraday laws, inductance, sound, and optical properties.'),
    ('PHY 108', 'General Practical Physics II', 1, '100 Level', 'Second Semester', 'Core / Compulsory', false, 'PHY 107', 'Laboratory experiments in electricity, magnetism, optics, circuit measurement, error treatment, and graphical analysis.'),
    ('CHM 102', 'General Chemistry II', 2, '100 Level', 'Second Semester', 'Core / Compulsory', false, 'CHM 101', 'Organic formulae and structure, homology, isomerism, hybridization, aliphatic and aromatic compounds, and key organic functional groups.'),
    ('CHM 108', 'General Chemistry Practical II', 1, '100 Level', 'Second Semester', 'Core / Compulsory', false, 'CHM 107', 'Organic laboratory experiments covering functional group identification, purification techniques, and synthesis basics.'),
    ('STA 112', 'Probability I', 2, '100 Level', 'Second Semester', 'Core / Compulsory', false, 'STA 111', 'Sample spaces, probability laws, conditional probability, independence, Bayes theorem, random variables, and standard discrete/continuous distributions.'),
    ('GET 102', 'Engineering Graphics and Solid Modelling I', 2, '100 Level', 'Second Semester', 'Core / Compulsory', false, 'None', 'Engineering drawing principles, dimensioning, orthographic projection, isometric drawing, CAD drafting, and solid modelling fundamentals.'),
    ('GST 112', 'Nigerian Peoples and Culture', 2, '100 Level', 'Second Semester', 'Core / Compulsory', false, 'None', 'Study of Nigerian history, cultures, indigenous institutions, citizenship, national integration, and socio-political development.'),
    ('IGB 102', 'Communication in Igbo Language', 1, '100 Level', 'Second Semester', 'Departmental Elective', true, 'IGB 101', 'Applied Igbo communication covering Igbo culture, history, worldview, literature, and standard oral/written expression.'),
    ('FRN 102', 'Communication in French II', 1, '100 Level', 'Second Semester', 'Departmental Elective', true, 'FRN 101', 'Continued French grammar, dialogue, oral drills, reading comprehension, and everyday conversational proficiency.'),

    -- =========================================================================
    -- 200 LEVEL — FIRST SEMESTER (HARMATTAN)
    -- =========================================================================
    ('COS 201', 'Computer Programming I', 3, '200 Level', 'First Semester', 'Core / Compulsory', false, 'COS 102', 'Structured programming fundamentals, data types, control flow, functions, arrays, strings, file handling, debugging, testing, and laboratory programming exercises.'),
    ('CSC 201', 'Computer and Applications I', 3, '200 Level', 'First Semester', 'Core / Compulsory', false, 'COS 101', 'Hardware/software systems, operating systems (Unix, Windows, Linux), application packages, number systems, binary arithmetic, language translators, and introductory programming.'),
    ('CSC 203', 'Discrete Structures', 2, '200 Level', 'First Semester', 'Core / Compulsory', false, 'MTH 101', 'Propositional and predicate logic, sets, functions, sequences, proof techniques, induction, counting principles, discrete probability, and recurrence relations.'),
    ('IFT 211', 'Digital Logic Design', 2, '200 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Number systems, Boolean algebra, switching theory, logic gates, combinational/sequential circuits, flip-flops, registers, counters, PLAs, PLDs, and FPGAs.'),
    ('SEN 201', 'Introduction to Software Engineering', 2, '200 Level', 'First Semester', 'Core / Compulsory', false, 'COS 102', 'Software lifecycle models, requirements, UML analysis and design, architecture, testing, maintenance, quality assurance, project management, and software engineering law.'),
    ('MTH 201', 'Mathematical Methods I', 2, '200 Level', 'First Semester', 'Core / Compulsory', false, 'MTH 102', 'Multivariable calculus, partial/directional derivatives, gradients, Jacobians, extrema, Lagrange multipliers, multiple integrals, sequences, and power series.'),
    ('STA 211', 'Probability II', 2, '200 Level', 'First Semester', 'Core / Compulsory', false, 'STA 112', 'Joint and conditional distributions, expectation, variance, moments, generating functions, Chebyshev inequality, law of large numbers, and central limit theorem.'),
    ('ENT 211', 'Entrepreneurship and Innovation', 2, '200 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Entrepreneurial mindset, Nigerian business environment, opportunity recognition, creativity, innovation, intellectual property, and venture planning basics.'),

    -- =========================================================================
    -- 200 LEVEL — SECOND SEMESTER (RAIN)
    -- =========================================================================
    ('COS 202', 'Computer Programming II', 3, '200 Level', 'Second Semester', 'Core / Compulsory', false, 'COS 201', 'Object-oriented programming, modularity, recursion, pointers/references, data structures, I/O streams, exception handling, and practical software projects.'),
    ('CSC 202', 'Computer and Applications II', 2, '200 Level', 'Second Semester', 'Core / Compulsory', false, 'CSC 201', 'Specialized application software (SPSS, MATLAB, Octave, LaTeX, CAD), scientific computing tools, algorithmic problem solving, and laboratory exercises.'),
    ('IFT 212', 'Computer Architecture and Organization', 2, '200 Level', 'Second Semester', 'Core / Compulsory', false, 'IFT 211', 'Von Neumann architecture, ISA, CPU datapath and control unit, assembly language, cache/virtual memory hierarchy, interrupts, and I/O organization.'),
    ('CSC 206', 'Linear Algebra for Machine Learning', 2, '200 Level', 'Second Semester', 'Core / Compulsory', false, 'MTH 201', 'Vectors, matrices, linear transformations, eigenvalues/eigenvectors, linear regression, regularization, PCA, and SVD with MATLAB/Python applications.'),
    ('CSC 208', 'Introduction to Graph Theory', 2, '200 Level', 'Second Semester', 'Core / Compulsory', false, 'CSC 203', 'Graph representations, connectivity, shortest paths (Dijkstra, Bellman-Ford), spanning trees (Prim, Kruskal), coloring, planarity, matching, and Python graph lab work.'),
    ('MTH 202', 'Elementary Differential Equations', 2, '200 Level', 'Second Semester', 'Core / Compulsory', false, 'MTH 201', 'First-order and second-order linear ODEs, undetermined coefficients, variation of parameters, Laplace transforms, series solutions, and applications.'),
    ('GET 204', 'Students Workshop Practice', 2, '200 Level', 'Second Semester', 'Core / Compulsory', false, 'None', 'Manufacturing technology, foundry, pattern making, joining/welding, industrial safety, machine-shop operations, and electrical workshop practice.'),
    ('GST 212', 'Philosophy, Logic and Human Existence', 2, '200 Level', 'Second Semester', 'Core / Compulsory', false, 'None', 'Survey of philosophical thought, symbolic and informal logic, fallacies, critical thinking, ethics, and human existence.'),
    ('CSC 210', 'Occupational Health and Safety in Computer Science', 1, '200 Level', 'Second Semester', 'Core / Compulsory', false, 'None', 'OHS legislation, hazard identification, computing-related disorders, workstation ergonomics, stress/mental health, and workplace safety programs.'),

    -- =========================================================================
    -- 300 LEVEL — FIRST SEMESTER (HARMATTAN)
    -- =========================================================================
    ('CSC 301', 'Data Structures', 3, '300 Level', 'First Semester', 'Core / Compulsory', false, 'COS 202', 'Abstract data types, arrays, stacks, queues, linked lists, trees, graphs, sorting/searching, memory management, efficiency analysis (Big-O), and C++ lab work.'),
    ('ICT 305', 'Data Communication System and Network', 3, '300 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Data transmission, modulation, multiplexing, OSI/TCP-IP models, LAN/WAN architectures, switching, routing, error control, and network security basics.'),
    ('CSC 311', 'Advanced Programming Techniques using Python', 3, '300 Level', 'First Semester', 'Departmental Elective', true, 'COS 202', 'Advanced Python idioms, OOP, generators, decorators, file/API processing, data manipulation, testing, and applied programming labs.'),
    ('CSC 313', 'Distributed Systems', 3, '300 Level', 'First Semester', 'Departmental Elective', true, 'None', 'Distributed architectures, inter-process communication, synchronization, fault tolerance, replication, distributed transactions, and cloud-scale systems.'),
    ('CSC 309', 'Artificial Intelligence', 2, '300 Level', 'First Semester', 'Core / Compulsory', false, 'CSC 301', 'Intelligent agents, heuristic search, knowledge representation, semantic networks, NLP, expert systems, fuzzy logic, computer vision basics, and robotics lab projects.'),
    ('CYB 201', 'Introduction to Cybersecurity and Strategy', 2, '300 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'CIA triad, authentication, access control, threat modeling, cyber defense strategies, incident response, cryptography basics, and cyber law/policy.'),
    ('CSC 303', 'Compiler Construction I', 2, '300 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Compilation phases, lexical/syntax/semantic analysis, grammars, parsing techniques, symbol tables, intermediate code, optimization, and LEX/YACC.'),
    ('CSC 315', 'Advanced Programming Techniques using C++', 3, '300 Level', 'First Semester', 'Departmental Elective', true, 'COS 202', 'Memory management, pointers, templates, STL, OOP design patterns, exception handling, file I/O, and high-performance C++ laboratory exercises.'),
    ('CSC 317', 'Assembly Language Programming', 2, '300 Level', 'First Semester', 'Departmental Elective', true, 'IFT 212', 'Low-level instruction sets, registers, addressing modes, directives, macros, interrupts, I/O operations, and interfacing assembly with high-level code.'),

    -- =========================================================================
    -- 300 LEVEL — SECOND SEMESTER (RAIN)
    -- =========================================================================
    ('CSC 308', 'Operating Systems', 3, '300 Level', 'Second Semester', 'Core / Compulsory', false, 'CSC 301', 'OS structures, processes, threads, CPU scheduling, synchronization, deadlocks, memory/virtual memory, file systems, I/O, security, and Linux lab work.'),
    ('DTS 304', 'Data Management I', 3, '300 Level', 'Second Semester', 'Core / Compulsory', false, 'None', 'Database concepts, ER/relational modelling, normalization, SQL, indexing, transaction processing, concurrency control, and DBMS design.'),
    ('COS 306', 'Web Design and Programming', 3, '300 Level', 'Second Semester', 'Core / Compulsory', false, 'None', 'Web architecture, HTML, CSS, JavaScript, DOM, HTTP, client-server programming, backend basics, web security, and interactive web projects.'),
    ('CSC 314', 'Advanced Programming Techniques using Java', 3, '300 Level', 'Second Semester', 'Core / Compulsory', false, 'COS 202', 'Core/advanced Java, OOP, collections, generics, exception handling, multithreading, JDBC, networking, GUI development, and enterprise lab projects.'),
    ('CSC 304', 'System Analysis and Design', 2, '300 Level', 'Second Semester', 'Core / Compulsory', false, 'SEN 201', 'SDLC, requirements gathering, data flow diagrams, system modelling, design specifications, implementation, testing, maintenance, and project management.'),
    ('CSC 322', 'Computer Science Innovation and New Technologies', 2, '300 Level', 'Second Semester', 'Core / Compulsory', false, 'None', 'Business models, IT entrepreneurship, product development, digital marketing, feasibility planning, ethics, legal issues, and emerging technologies.'),
    ('ENT 312', 'Venture Creation', 2, '300 Level', 'Second Semester', 'Core / Compulsory', false, 'ENT 211', 'Opportunity identification, business planning, entrepreneurial finance, e-commerce, marketing, family/small business management, negotiation, and pitching.'),
    ('GST 312', 'Peace and Conflict Resolution', 2, '300 Level', 'Second Semester', 'Core / Compulsory', false, 'None', 'Conflict theory, peacebuilding, ADR, mediation, Nigerian conflict case studies, international organizations, and post-conflict crisis management.'),
    ('CSC 302', 'Embedded Systems', 2, '300 Level', 'Second Semester', 'Departmental Elective', true, 'IFT 212', 'Microcontrollers, real-time OS concepts, sensors/actuators, hardware-software co-design, firmware development, and embedded interfacing.'),
    ('CSC 306', 'Programming for Data Science using R', 2, '300 Level', 'Second Semester', 'Departmental Elective', true, 'STA 211', 'R programming fundamentals, data wrangling, exploratory visualization, statistical modelling, hypothesis testing, and reproducible analytics.'),
    ('CSC 310', 'Principles of Cluster and Grid Computing', 2, '300 Level', 'Second Semester', 'Departmental Elective', true, 'None', 'Parallel cluster architectures, grid middleware, job scheduling, resource management, distributed storage, and high-throughput computing.'),
    ('CSC 316', 'Assembly Language Programming', 2, '300 Level', 'Second Semester', 'Departmental Elective', true, 'IFT 212', 'Assembler architecture, instruction mnemonics, memory addressing, interrupts, system calls, and machine-level optimization labs.'),

    -- =========================================================================
    -- 400 LEVEL — FIRST SEMESTER (HARMATTAN)
    -- =========================================================================
    ('COS 409', 'Research Methodology and Technical Report Writing', 3, '400 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Research design, literature review, sampling, data analysis, academic citation, proposal preparation, and technical report/thesis writing.'),
    ('CSC 401', 'Algorithm and Complexity Analysis', 2, '400 Level', 'First Semester', 'Core / Compulsory', false, 'CSC 301', 'Asymptotic notation, recurrence relations, divide-and-conquer, greedy, dynamic programming, backtracking, complexity classes (P, NP, NP-complete).'),
    ('CSC 402', 'Ethics and Legal Issues in Computer Science', 2, '400 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Professional ethics, privacy, intellectual property, cybercrime legislation, data protection, social responsibility, and legal obligations in computing.'),
    ('INS 401', 'Project Management', 2, '400 Level', 'First Semester', 'Core / Compulsory', false, 'SEN 201', 'IT project planning, scope/time/cost management, risk analysis, scheduling (PERT/CPM), agile execution, quality management, and stakeholder communication.'),
    ('CSC 403', 'General Programming Laboratory', 2, '400 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'Intensive hands-on programming laboratory covering multi-language software development, debugging, testing, profiling, and integration.'),
    ('CSC 405', 'Unix Operating Systems', 2, '400 Level', 'First Semester', 'Core / Compulsory', false, 'CSC 308', 'Unix/Linux kernel architecture, shell scripting, system calls, process/file management, permissions, pipes, sockets, and systems administration labs.'),
    ('CSC 407', 'Database Systems Concepts', 2, '400 Level', 'First Semester', 'Core / Compulsory', false, 'DTS 304', 'Relational algebra/calculus, query optimization, indexing, transactions, ACID, recovery, distributed databases, and NoSQL/modern DBMS concepts.'),
    ('CSC 413', 'Fundamentals of Machine Learning', 2, '400 Level', 'First Semester', 'Core / Compulsory', false, 'CSC 206', 'Supervised and unsupervised learning, regression, classification, clustering, model evaluation, overfitting/regularization, and Python ML labs.'),
    ('CSC 419', 'Formal Models of Computation', 2, '400 Level', 'First Semester', 'Core / Compulsory', false, 'CSC 203', 'Formal languages, automata theory, context-free grammars, pushdown automata, Turing machines, decidability, and computability.'),
    ('CSC 411', 'Human Computer Interaction', 1, '400 Level', 'First Semester', 'Core / Compulsory', false, 'None', 'User-centered design, interaction principles, usability heuristics, prototyping, accessibility, and evaluation of interactive systems.'),
    ('CSC 415', 'Compiler Construction II', 2, '400 Level', 'First Semester', 'Departmental Elective', true, 'CSC 303', 'Bottom-up LR parsing, runtime storage organization, intermediate representations, code optimization, register allocation, and target code generation.'),
    ('CSC 417', 'Concurrent System Programming', 2, '400 Level', 'First Semester', 'Departmental Elective', true, 'CSC 308', 'Threads, mutual exclusion, semaphores, monitors, message passing, deadlock handling, race conditions, and concurrent programming languages.'),
    ('CSC 421', 'Startup Engineering', 2, '400 Level', 'First Semester', 'Departmental Elective', true, 'ENT 312', 'Lean startup development, MVP engineering, product-market fit, DevOps basics, cloud deployment, growth metrics, and tech venture execution.'),
    ('CSC 423', 'Edge Computing', 2, '400 Level', 'First Semester', 'Departmental Elective', true, 'ICT 305', 'Edge vs cloud architectures, fog computing, low-latency processing, edge AI, IoT integration, security, and deployment patterns.'),
    ('STA 311', 'Statistical Inference III', 1, '400 Level', 'First Semester', 'Departmental Elective', true, 'STA 211', 'Advanced estimation, likelihood theory, hypothesis testing, non-parametric methods, and statistical inference applications.'),

    -- =========================================================================
    -- 400 LEVEL — SECOND SEMESTER (RAIN) — SIWES
    -- =========================================================================
    ('CSC 299', 'SIWES I', 3, '400 Level', 'Second Semester', 'Core / Compulsory', false, 'None', 'Students Industrial Work Experience Scheme I — 3 months industrial attachment in approved computing organizations.'),
    ('CSC 399', 'SIWES II', 3, '400 Level', 'Second Semester', 'Core / Compulsory', false, 'CSC 299', 'Students Industrial Work Experience Scheme II — continued industrial training with logbook and technical supervision.'),
    ('CSC 499', 'SIWES III', 6, '400 Level', 'Second Semester', 'Core / Compulsory', false, 'CSC 399', 'Students Industrial Work Experience Scheme III — 6 months industrial attachment, technical report submission, and oral defense.')
)
INSERT INTO public.courses (
  code, title, credit_units, level, semester, academic_session, curriculum,
  course_type, is_elective, prerequisites, description
)
SELECT
  s.code, s.title, s.credit_units, s.level, s.semester, '2026/2027', 'CCMAS',
  s.course_type, s.is_elective, s.prerequisites, s.description
FROM seed_ccmas s
WHERE NOT EXISTS (
  SELECT 1
  FROM public.courses c
  WHERE UPPER(REPLACE(c.code, ' ', '')) = UPPER(REPLACE(s.code, ' ', ''))
    AND c.level = s.level
    AND c.semester = s.semester
    AND COALESCE(c.academic_session, '2026/2027') = '2026/2027'
);
