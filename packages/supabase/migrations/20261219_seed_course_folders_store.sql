-- =============================================================================
-- NACOS FUTO: CCMAS-First + BMAS Course Folders Seed (store_course_folders)
-- Sources:
--   1. CCMAS Undergraduate Student Handbook (May 2024, pp. 21–24) — PRIORITY
--   2. BMAS Departmental Handbook (pp. 17–25) — non-clashing courses appended
--
-- Behavior:
--   - Deduplicates strictly by course code prefix (e.g. "CSC 501" === "CSC 501 - ...")
--   - Places ALL CCMAS courses FIRST (ordered by importance & credit units),
--     then non-clashing BMAS courses right after (ordered by importance & units).
--   - PRESERVES every existing Google Drive URL attached to any matching code.
--   - Keeps any custom non-handbook folders added manually by admins.
--   - Editable/deletable afterwards in Portal Admin -> Course Google Drive Folders.
-- =============================================================================

DO $$
DECLARE
  v_existing_raw TEXT;
  v_existing JSONB := '[]'::jsonb;
  v_seed JSONB := $json$[
    {
      "level": "100 Level",
      "shortLevel": "100L",
      "title": "100 Level",
      "description": "First year foundational courses, lecture notes & past questions",
      "drive_url": "",
      "semesters": {
        "First Semester": [
          {"id": "cc-cos101", "name": "COS 101 - Introduction to Computing Sciences", "drive_url": ""},
          {"id": "cc-mth101", "name": "MTH 101 - Elementary Mathematics I", "drive_url": ""},
          {"id": "cc-gst111", "name": "GST 111 - Communication in English", "drive_url": ""},
          {"id": "cc-phy101", "name": "PHY 101 - General Physics I", "drive_url": ""},
          {"id": "cc-phy107", "name": "PHY 107 - General Practical Physics I", "drive_url": ""},
          {"id": "cc-chm101", "name": "CHM 101 - General Chemistry I", "drive_url": ""},
          {"id": "cc-chm107", "name": "CHM 107 - General Chemistry Practical I", "drive_url": ""},
          {"id": "cc-sta111", "name": "STA 111 - Descriptive Statistics", "drive_url": ""},
          {"id": "cc-gst103", "name": "GST 103 - Humanities", "drive_url": ""},
          {"id": "cc-igb101", "name": "IGB 101 - Introduction to Igbo Grammar, Composition and Comprehension", "drive_url": ""},
          {"id": "cc-frn101", "name": "FRN 101 - Communication in French I", "drive_url": ""},
          {"id": "hb-bio101", "name": "BIO 101 - Biology for Physical Sciences", "drive_url": ""},
          {"id": "hb-gst101", "name": "GST 101 - Use of English I", "drive_url": ""},
          {"id": "hb-eng101", "name": "ENG 101 - Workshop Practice I", "drive_url": ""},
          {"id": "hb-eng103", "name": "ENG 103 - Engineering Drawing I", "drive_url": ""}
        ],
        "Second Semester": [
          {"id": "cc-cos102", "name": "COS 102 - Problem Solving", "drive_url": ""},
          {"id": "cc-mth102", "name": "MTH 102 - Elementary Mathematics II", "drive_url": ""},
          {"id": "cc-gst102", "name": "GST 102 - Communication in English II", "drive_url": ""},
          {"id": "cc-phy102", "name": "PHY 102 - General Physics II", "drive_url": ""},
          {"id": "cc-phy108", "name": "PHY 108 - General Practical Physics II", "drive_url": ""},
          {"id": "cc-chm102", "name": "CHM 102 - General Chemistry II", "drive_url": ""},
          {"id": "cc-chm108", "name": "CHM 108 - General Chemistry Practical II", "drive_url": ""},
          {"id": "cc-sta112", "name": "STA 112 - Probability I", "drive_url": ""},
          {"id": "cc-get102", "name": "GET 102 - Engineering Graphics and Solid Modelling I", "drive_url": ""},
          {"id": "cc-gst112", "name": "GST 112 - Nigerian Peoples and Culture", "drive_url": ""},
          {"id": "cc-igb102", "name": "IGB 102 - Communication in Igbo Language", "drive_url": ""},
          {"id": "cc-frn102", "name": "FRN 102 - Communication in French II", "drive_url": ""},
          {"id": "hb-gst108", "name": "GST 108 - Polity and Economy of Nigeria", "drive_url": ""},
          {"id": "hb-gst110", "name": "GST 110 - Science, Technology and Society", "drive_url": ""},
          {"id": "hb-eng102", "name": "ENG 102 - Workshop Practice II", "drive_url": ""},
          {"id": "hb-eng104", "name": "ENG 104 - Engineering Drawing II", "drive_url": ""}
        ]
      }
    },
    {
      "level": "200 Level",
      "shortLevel": "200L",
      "title": "200 Level",
      "description": "Second year departmental courses & past questions",
      "drive_url": "",
      "semesters": {
        "First Semester": [
          {"id": "cc-cos201", "name": "COS 201 - Computer Programming I", "drive_url": ""},
          {"id": "cc-csc201", "name": "CSC 201 - Computer and Applications I", "drive_url": ""},
          {"id": "cc-csc203", "name": "CSC 203 - Discrete Structures", "drive_url": ""},
          {"id": "cc-ift211", "name": "IFT 211 - Digital Logic Design", "drive_url": ""},
          {"id": "cc-sen201", "name": "SEN 201 - Introduction to Software Engineering", "drive_url": ""},
          {"id": "cc-mth201", "name": "MTH 201 - Mathematical Methods I", "drive_url": ""},
          {"id": "cc-sta211", "name": "STA 211 - Probability II", "drive_url": ""},
          {"id": "cc-ent211", "name": "ENT 211 - Entrepreneurship and Innovation", "drive_url": ""},
          {"id": "hb-mth203", "name": "MTH 203 - Elementary Differential Equations I", "drive_url": ""},
          {"id": "hb-phy201", "name": "PHY 201 - Applied Electricity I", "drive_url": ""},
          {"id": "hb-eng201", "name": "ENG 201 - Workshop Practice III", "drive_url": ""},
          {"id": "hb-gst201", "name": "GST 201 - Social Science II", "drive_url": ""}
        ],
        "Second Semester": [
          {"id": "cc-cos202", "name": "COS 202 - Computer Programming II", "drive_url": ""},
          {"id": "cc-csc202", "name": "CSC 202 - Computer and Applications II", "drive_url": ""},
          {"id": "cc-ift212", "name": "IFT 212 - Computer Architecture and Organization", "drive_url": ""},
          {"id": "cc-csc206", "name": "CSC 206 - Linear Algebra for Machine Learning", "drive_url": ""},
          {"id": "cc-csc208", "name": "CSC 208 - Introduction to Graph Theory", "drive_url": ""},
          {"id": "cc-mth202", "name": "MTH 202 - Elementary Differential Equations", "drive_url": ""},
          {"id": "cc-get204", "name": "GET 204 - Students Workshop Practice", "drive_url": ""},
          {"id": "cc-gst212", "name": "GST 212 - Philosophy, Logic and Human Existence", "drive_url": ""},
          {"id": "cc-csc210", "name": "CSC 210 - Occupational Health and Safety in Computer Science", "drive_url": ""},
          {"id": "hb-cit202", "name": "CIT 202 - Computer Programming I", "drive_url": ""},
          {"id": "hb-cit204", "name": "CIT 204 - Computer Architecture and Organization I", "drive_url": ""},
          {"id": "hb-csc204", "name": "CSC 204 - Fundamentals of Cyber Security II", "drive_url": ""},
          {"id": "hb-mth222", "name": "MTH 222 - Numerical Methods", "drive_url": ""},
          {"id": "hb-sta212", "name": "STA 212 - Probability and Random Variables", "drive_url": ""},
          {"id": "hb-siw200", "name": "SIW 200 - SIWES (Industrial Training)", "drive_url": ""}
        ]
      }
    },
    {
      "level": "300 Level",
      "shortLevel": "300L",
      "title": "300 Level",
      "description": "Third year core computing & practical courses",
      "drive_url": "",
      "semesters": {
        "First Semester": [
          {"id": "cc-csc301", "name": "CSC 301 - Data Structures", "drive_url": ""},
          {"id": "cc-ict305", "name": "ICT 305 - Data Communication System and Network", "drive_url": ""},
          {"id": "cc-csc311", "name": "CSC 311 - Advanced Programming Techniques using Python", "drive_url": ""},
          {"id": "cc-csc313", "name": "CSC 313 - Distributed Systems", "drive_url": ""},
          {"id": "cc-csc309", "name": "CSC 309 - Artificial Intelligence", "drive_url": ""},
          {"id": "cc-cyb201", "name": "CYB 201 - Introduction to Cybersecurity and Strategy", "drive_url": ""},
          {"id": "cc-csc303", "name": "CSC 303 - Compiler Construction I", "drive_url": ""},
          {"id": "cc-csc315", "name": "CSC 315 - Advanced Programming Techniques using C++", "drive_url": ""},
          {"id": "cc-csc317", "name": "CSC 317 - Assembly Language Programming", "drive_url": ""},
          {"id": "hb-cit303", "name": "CIT 303 - System Analysis and Design", "drive_url": ""},
          {"id": "hb-csc305", "name": "CSC 305 - Data Structures and Algorithms", "drive_url": ""},
          {"id": "hb-csc307", "name": "CSC 307 - Structured Programming", "drive_url": ""},
          {"id": "hb-cit301", "name": "CIT 301 - Operating Systems I", "drive_url": ""},
          {"id": "hb-cit305", "name": "CIT 305 - Introduction to Software Engineering", "drive_url": ""},
          {"id": "hb-phy303", "name": "PHY 303 - Applied Electronics", "drive_url": ""},
          {"id": "hb-ens301", "name": "ENS 301 - Introduction to Entrepreneurship & Innovation I", "drive_url": ""},
          {"id": "hb-mth303", "name": "MTH 303 - Real Analysis I", "drive_url": ""},
          {"id": "hb-sta311", "name": "STA 311 - Introduction to Statistical Inference", "drive_url": ""}
        ],
        "Second Semester": [
          {"id": "cc-csc308", "name": "CSC 308 - Operating Systems", "drive_url": ""},
          {"id": "cc-dts304", "name": "DTS 304 - Data Management I", "drive_url": ""},
          {"id": "cc-cos306", "name": "COS 306 - Web Design and Programming", "drive_url": ""},
          {"id": "cc-csc314", "name": "CSC 314 - Advanced Programming Techniques using Java", "drive_url": ""},
          {"id": "cc-csc304", "name": "CSC 304 - System Analysis and Design", "drive_url": ""},
          {"id": "cc-csc322", "name": "CSC 322 - Computer Science Innovation and New Technologies", "drive_url": ""},
          {"id": "cc-ent312", "name": "ENT 312 - Venture Creation", "drive_url": ""},
          {"id": "cc-gst312", "name": "GST 312 - Peace and Conflict Resolution", "drive_url": ""},
          {"id": "cc-csc302", "name": "CSC 302 - Embedded Systems", "drive_url": ""},
          {"id": "cc-csc306", "name": "CSC 306 - Programming for Data Science using R", "drive_url": ""},
          {"id": "cc-csc310", "name": "CSC 310 - Principles of Cluster and Grid Computing", "drive_url": ""},
          {"id": "cc-csc316", "name": "CSC 316 - Assembly Language Programming", "drive_url": ""},
          {"id": "hb-cit304", "name": "CIT 304 - Database Management Systems Design I", "drive_url": ""},
          {"id": "hb-cit302", "name": "CIT 302 - Computer Programming II", "drive_url": ""},
          {"id": "hb-cit306", "name": "CIT 306 - Web Design and Programming I", "drive_url": ""},
          {"id": "hb-csc312", "name": "CSC 312 - Object-Oriented Programming", "drive_url": ""},
          {"id": "hb-ens302", "name": "ENS 302 - Business Creation, Growth and Corporate Governance", "drive_url": ""},
          {"id": "hb-mth304", "name": "MTH 304 - Real Analysis II", "drive_url": ""}
        ]
      }
    },
    {
      "level": "400 Level",
      "shortLevel": "400L",
      "title": "400 Level",
      "description": "Fourth year advanced modules, SIWES & past questions",
      "drive_url": "",
      "semesters": {
        "First Semester": [
          {"id": "cc-cos409", "name": "COS 409 - Research Methodology and Technical Report Writing", "drive_url": ""},
          {"id": "cc-csc401", "name": "CSC 401 - Algorithm and Complexity Analysis", "drive_url": ""},
          {"id": "cc-csc402", "name": "CSC 402 - Ethics and Legal Issues in Computer Science", "drive_url": ""},
          {"id": "cc-ins401", "name": "INS 401 - Project Management", "drive_url": ""},
          {"id": "cc-csc403", "name": "CSC 403 - General Programming Laboratory", "drive_url": ""},
          {"id": "cc-csc405", "name": "CSC 405 - Unix Operating Systems", "drive_url": ""},
          {"id": "cc-csc407", "name": "CSC 407 - Database Systems Concepts", "drive_url": ""},
          {"id": "cc-csc413", "name": "CSC 413 - Fundamentals of Machine Learning", "drive_url": ""},
          {"id": "cc-csc419", "name": "CSC 419 - Formal Models of Computation", "drive_url": ""},
          {"id": "cc-csc411", "name": "CSC 411 - Human Computer Interaction", "drive_url": ""},
          {"id": "cc-csc415", "name": "CSC 415 - Compiler Construction II", "drive_url": ""},
          {"id": "cc-csc417", "name": "CSC 417 - Concurrent System Programming", "drive_url": ""},
          {"id": "cc-csc421", "name": "CSC 421 - Startup Engineering", "drive_url": ""},
          {"id": "cc-csc423", "name": "CSC 423 - Edge Computing", "drive_url": ""},
          {"id": "cc-sta311", "name": "STA 311 - Statistical Inference III", "drive_url": ""},
          {"id": "hb-cit401", "name": "CIT 401 - Database Management Systems Design II", "drive_url": ""},
          {"id": "hb-csc409", "name": "CSC 409 - Human Computer Interface Design", "drive_url": ""},
          {"id": "hb-ift405", "name": "IFT 405 - Research Methodology & Capstone Management", "drive_url": ""},
          {"id": "hb-sta451", "name": "STA 451 - Design and Analysis of Experiments I", "drive_url": ""}
        ],
        "Second Semester": [
          {"id": "cc-csc499", "name": "CSC 499 - SIWES III", "drive_url": ""},
          {"id": "cc-csc299", "name": "CSC 299 - SIWES I", "drive_url": ""},
          {"id": "cc-csc399", "name": "CSC 399 - SIWES II", "drive_url": ""},
          {"id": "hb-siw400", "name": "SIW 400 - Student Industrial Attachment", "drive_url": ""}
        ]
      }
    },
    {
      "level": "500 Level",
      "shortLevel": "500L",
      "title": "500 Level",
      "description": "Final year research, projects & specialized electives",
      "drive_url": "",
      "semesters": {
        "First Semester": [
          {"id": "cc-csc597", "name": "CSC 597 - Final Year Project I", "drive_url": ""},
          {"id": "cc-csc501", "name": "CSC 501 - Data Analytics for Business Intelligence", "drive_url": ""},
          {"id": "cc-csc503", "name": "CSC 503 - Computer Networks and Communications", "drive_url": ""},
          {"id": "cc-csc505", "name": "CSC 505 - System Performance Evaluation", "drive_url": ""},
          {"id": "cc-csc507", "name": "CSC 507 - Principles of Modeling and Simulation", "drive_url": ""},
          {"id": "cc-csc509", "name": "CSC 509 - Introduction to Deep Learning", "drive_url": ""},
          {"id": "cc-csc511", "name": "CSC 511 - Software Engineering", "drive_url": ""},
          {"id": "cc-csc515", "name": "CSC 515 - Computer Graphics and Visualization", "drive_url": ""},
          {"id": "cc-csc513", "name": "CSC 513 - Seminar", "drive_url": ""},
          {"id": "cc-csc517", "name": "CSC 517 - Application Development for Mobile Systems", "drive_url": ""},
          {"id": "cc-csc519", "name": "CSC 519 - Principles and Applications of Blockchain", "drive_url": ""},
          {"id": "cc-csc521", "name": "CSC 521 - Virtual and Augmented Reality Systems", "drive_url": ""},
          {"id": "cc-csc523", "name": "CSC 523 - Evolutionary Computation", "drive_url": ""},
          {"id": "cc-csc525", "name": "CSC 525 - Parallel Programming", "drive_url": ""},
          {"id": "cc-csc527", "name": "CSC 527 - Optimization Techniques in Computer Science", "drive_url": ""},
          {"id": "hb-csc555", "name": "CSC 555 - Final Year Project", "drive_url": ""},
          {"id": "hb-sta513", "name": "STA 513 - Sampling Theory and Survey Methods II", "drive_url": ""}
        ],
        "Second Semester": [
          {"id": "cc-csc598", "name": "CSC 598 - Final Year Project II", "drive_url": ""},
          {"id": "cc-csc506", "name": "CSC 506 - Internet of Things", "drive_url": ""},
          {"id": "cc-csc504", "name": "CSC 504 - Information Retrieval Systems and Applications", "drive_url": ""},
          {"id": "cc-csc508", "name": "CSC 508 - Natural Language Processing", "drive_url": ""},
          {"id": "cc-csc510", "name": "CSC 510 - Computer Vision Techniques", "drive_url": ""},
          {"id": "cc-csc512", "name": "CSC 512 - Robotics Systems", "drive_url": ""},
          {"id": "cc-csc514", "name": "CSC 514 - Cloud Computing", "drive_url": ""},
          {"id": "cc-csc516", "name": "CSC 516 - Principles and Applications of Blockchain", "drive_url": ""},
          {"id": "cc-csc502", "name": "CSC 502 - Professional Practice in Computer Science", "drive_url": ""},
          {"id": "cc-csc518", "name": "CSC 518 - Statistical Pattern Recognition", "drive_url": ""},
          {"id": "cc-csc520", "name": "CSC 520 - Reasoning Under Uncertainty", "drive_url": ""},
          {"id": "cc-csc522", "name": "CSC 522 - Principles and Techniques of Data Visualization", "drive_url": ""},
          {"id": "cc-csc524", "name": "CSC 524 - Foundations of Constraint Programming", "drive_url": ""},
          {"id": "cc-csc526", "name": "CSC 526 - Metaheuristic Algorithms", "drive_url": ""},
          {"id": "cc-csc528", "name": "CSC 528 - Bioinformatics", "drive_url": ""},
          {"id": "cc-csc530", "name": "CSC 530 - Biometrics Systems", "drive_url": ""},
          {"id": "hb-csc556", "name": "CSC 556 - Final Year Project", "drive_url": ""},
          {"id": "hb-sta502", "name": "STA 502 - Decision Theory", "drive_url": ""}
        ]
      }
    },
    {
      "level": "Other Resources",
      "shortLevel": "Other",
      "title": "Other Resources",
      "description": "General guides, handbooks, tools & supplementary materials",
      "drive_url": "",
      "semesters": {
        "First Semester": [],
        "Second Semester": []
      }
    }
  ]$json$::jsonb;
  v_result JSONB := '[]'::jsonb;
  v_seed_lvl JSONB;
  v_exist_lvl JSONB;
  v_sem TEXT;
  v_exist_items JSONB;
  v_seed_items JSONB;
  v_merged_items JSONB;
  v_seed_item JSONB;
  v_exist_item JSONB;
  v_code_key TEXT;
  v_exist_key TEXT;
  v_found_url TEXT;
  v_seen TEXT[];
BEGIN
  SELECT academic_session INTO v_existing_raw
  FROM public.id_card_settings
  WHERE id = 'store_course_folders';

  IF v_existing_raw IS NOT NULL AND length(trim(v_existing_raw)) > 0 THEN
    BEGIN
      v_existing := v_existing_raw::jsonb;
    EXCEPTION WHEN OTHERS THEN
      v_existing := '[]'::jsonb;
    END;
  END IF;

  FOR v_seed_lvl IN SELECT * FROM jsonb_array_elements(v_seed) LOOP
    v_exist_lvl := NULL;
    SELECT elem INTO v_exist_lvl
    FROM jsonb_array_elements(v_existing) elem
    WHERE lower(trim(elem->>'level')) = lower(trim(v_seed_lvl->>'level'))
    LIMIT 1;

    FOR v_sem IN SELECT unnest(ARRAY['First Semester', 'Second Semester']) LOOP
      v_exist_items := COALESCE(v_exist_lvl->'semesters'->v_sem, '[]'::jsonb);
      v_seed_items := COALESCE(v_seed_lvl->'semesters'->v_sem, '[]'::jsonb);
      v_merged_items := '[]'::jsonb;
      v_seen := ARRAY[]::TEXT[];

      -- 1. Insert CCMAS first, then non-clashing BMAS (already ordered by importance/units),
      --    inheriting any existing Google Drive URL attached to the same course code.
      FOR v_seed_item IN SELECT * FROM jsonb_array_elements(v_seed_items) LOOP
        v_code_key := upper(regexp_replace(split_part(COALESCE(v_seed_item->>'name', ''), '-', 1), '\s+', '', 'g'));
        v_found_url := '';

        FOR v_exist_item IN SELECT * FROM jsonb_array_elements(v_exist_items) LOOP
          v_exist_key := upper(regexp_replace(split_part(COALESCE(v_exist_item->>'name', ''), '-', 1), '\s+', '', 'g'));
          IF v_exist_key = v_code_key AND COALESCE(trim(v_exist_item->>'drive_url'), '') <> '' THEN
            v_found_url := trim(v_exist_item->>'drive_url');
            EXIT;
          END IF;
        END LOOP;

        IF v_found_url <> '' THEN
          v_seed_item := jsonb_set(v_seed_item, ARRAY['drive_url'], to_jsonb(v_found_url), true);
        END IF;

        IF v_code_key <> '' AND NOT (v_code_key = ANY(v_seen)) THEN
          v_seen := array_append(v_seen, v_code_key);
          v_merged_items := v_merged_items || jsonb_build_array(v_seed_item);
        END IF;
      END LOOP;

      -- 2. Preserve any custom non-handbook folders added manually by admins
      FOR v_exist_item IN SELECT * FROM jsonb_array_elements(v_exist_items) LOOP
        v_exist_key := upper(regexp_replace(split_part(COALESCE(v_exist_item->>'name', ''), '-', 1), '\s+', '', 'g'));
        IF v_exist_key <> '' AND NOT (v_exist_key = ANY(v_seen)) THEN
          v_seen := array_append(v_seen, v_exist_key);
          v_merged_items := v_merged_items || jsonb_build_array(v_exist_item);
        END IF;
      END LOOP;

      v_seed_lvl := jsonb_set(v_seed_lvl, ARRAY['semesters', v_sem], v_merged_items, true);
    END LOOP;

    -- Preserve existing root drive_url if already set
    IF v_exist_lvl IS NOT NULL AND COALESCE(trim(v_exist_lvl->>'drive_url'), '') <> '' THEN
      v_seed_lvl := jsonb_set(v_seed_lvl, ARRAY['drive_url'], v_exist_lvl->'drive_url', true);
    END IF;

    v_result := v_result || jsonb_build_array(v_seed_lvl);
  END LOOP;

  INSERT INTO public.id_card_settings (id, academic_session, updated_at)
  VALUES ('store_course_folders', v_result::text, NOW())
  ON CONFLICT (id) DO UPDATE
    SET academic_session = EXCLUDED.academic_session,
        updated_at = NOW();
END $$;
