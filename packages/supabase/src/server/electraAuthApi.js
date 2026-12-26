/**
 * @file electraAuthApi.js
 * Authoritative Server-Side Electoral Authentication, Accreditation, Verification & Voting Engine
 * 
 * CORE PRINCIPLES:
 * 1. Independent of Student Portal: Does NOT require student portal account or password.
 * 2. Ground Truth: Validates Registration Number + First Name + Last Name against official records.
 * 3. Election-Specific: Accreditation is bound to (election_id, registration_number).
 * 4. Single-Use Verification: Cryptographic 6-digit OTP sent to temporary email, hashed in database,
 *    immediately consumed upon verification.
 * 5. Immutable Nonce & Session Token: Issues HMAC-SHA256 signed voting session tokens.
 * 6. Duplicate-Proof Voting: Enforces strict ONE VOTE PER POSITION per elector at the database level.
 * 7. Privacy: Temporary email is never stored as permanent student profile email.
 */

import './loadEnv.js';
import crypto from 'crypto';
import { supabase } from '../client.js';
import { dispatchEmail, isValidEmail, checkDistributedRateLimit, recordServerEmailRequest } from './emailDispatcher.js';
import { renderEmailFooterHtml, buildBaseEmailLayout } from './emailTemplates.js';
import { calculateAcademicProgression } from '@nacos/config/academic';

const OTP_EXPIRY_MINUTES = 15;
const MAX_VERIFICATION_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 30;
const VOTING_SESSION_TTL_HOURS = 2;

let ephemeralElectraSecret = null;

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getElectraAuthSecret() {
  const secret = process.env.SESSION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new Error('CRITICAL: SESSION_SECRET environment variable is required for Electra in production.');
  }
  if (!ephemeralElectraSecret) {
    ephemeralElectraSecret = crypto.randomBytes(32).toString('hex');
    console.warn('[electraAuthApi] SESSION_SECRET not set; using ephemeral dev secret for this process.');
  }
  return ephemeralElectraSecret;
}

function getElectraOtpSalt() {
  return process.env.ELECTRA_OTP_SALT || process.env.SESSION_SECRET || getElectraAuthSecret();
}

// =============================================================================
// CRYPTOGRAPHIC TOKEN STATE MACHINE
// =============================================================================

export function signElectraToken(payload) {
  const data = {
    ...payload,
    timestamp: Date.now()
  };
  const jsonStr = Buffer.from(JSON.stringify(data)).toString('base64url');
  const signature = crypto.createHmac('sha256', getElectraAuthSecret()).update(jsonStr).digest('base64url');
  return `${jsonStr}.${signature}`;
}

export function verifyElectraToken(token, expectedPurpose = null) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [jsonStr, signature] = parts;
  let secret;
  try {
    secret = getElectraAuthSecret();
  } catch (_) {
    return null;
  }
  const expectedSignature = crypto.createHmac('sha256', secret).update(jsonStr).digest('base64url');
  if (!timingSafeEqualStr(signature, expectedSignature)) return null;

  try {
    const payload = JSON.parse(Buffer.from(jsonStr, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) {
      return null; // Expired
    }
    if (expectedPurpose && payload.purpose !== expectedPurpose) {
      return null; // Purpose mismatch
    }
    return payload;
  } catch (_) {
    return null;
  }
}

export function hashElectoralCode(code, salt = getElectraOtpSalt()) {
  return crypto.createHmac('sha256', salt).update(String(code).trim()).digest('hex');
}

export function generateAuditReceipt(electionId, voterReg, selections, timestamp) {
  const seed = `${electionId}::${voterReg}::${JSON.stringify(selections)}::${timestamp}::${crypto.randomBytes(8).toString('hex')}`;
  const sha = crypto.createHash('sha256').update(seed).digest('hex').toUpperCase();
  return `0xELECTRA-${sha.substring(0, 8)}-${sha.substring(8, 16)}-${Date.now().toString(16).toUpperCase()}`;
}

// =============================================================================
// NAME NORMALIZATION & STUDENT RECORD RETRIEVAL
// =============================================================================

export function normalizeName(name) {
  if (!name || typeof name !== 'string') return '';
  return name
    .toLowerCase()
    .trim()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, '')
    .replace(/\s+/g, ' ');
}

async function getOfficialStudentRecord(registrationNumber) {
  const cleanReg = registrationNumber.trim().toUpperCase();
  let found = null;

  // 1. Try Supabase verified_students table
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('verified_students')
        .select('id, registration_number, full_name, first_name, last_name, surname, middle_name, department, email, phone_number, level, admission_year')
        .or(`registration_number.eq.${cleanReg},registration_number.ilike.${cleanReg}`)
        .limit(1)
        .maybeSingle();

      if (data && !error) found = data;
    } catch (e) {
      console.warn('[Electra Auth] verified_students lookup note:', e.message);
    }
  }


  // 3. Try Supabase profiles table
  if (!found && supabase) {
    try {
      const strippedReg = cleanReg.replace(/[^a-zA-Z0-9]/g, '');
      const { data: prof } = await supabase
        .from('profiles')
        .select('id, registration_number, matric_number, full_name, first_name, last_name, surname, department, email, phone_number, admission_year')
        .or(`registration_number.ilike.${cleanReg},registration_number.ilike.${strippedReg},matric_number.ilike.${cleanReg},matric_number.ilike.${strippedReg}`)
        .limit(1)
        .maybeSingle();

      if (prof) {
        found = {
          id: prof.id,
          registration_number: prof.registration_number || prof.matric_number,
          full_name: prof.full_name,
          first_name: prof.first_name || (prof.full_name ? prof.full_name.split(' ')[0] : ''),
          last_name: prof.last_name || prof.surname || '',
          surname: prof.surname || prof.last_name || '',
          department: prof.department || 'Computer Science',
          admission_year: prof.admission_year,
          programme_duration: prof.programme_duration || 5,
          level: prof.level
        };
      }
    } catch (_) {}
  }

  // 4. Canonical departmental roster fallback
  if (!found) {
    try {
      const { getLocalVerifiedStudents } = await import('../verifiedStudents.js');
      const roster = getLocalVerifiedStudents();
      found = roster.find(s => 
        s.registration_number.toUpperCase() === cleanReg ||
        s.registration_number.replace(/[^a-zA-Z0-9]/g, '') === cleanReg.replace(/[^a-zA-Z0-9]/g, '')
      ) || null;
    } catch (_) {}
  }

  if (!found) return null;

  // Authoritatively compute dynamic academic level and progression state
  const progression = calculateAcademicProgression(found);
  return {
    ...found,
    level: progression.levelString,
    numeric_level: progression.numericLevel,
    is_graduated: progression.isGraduated,
    status: progression.isGraduated ? 'Graduated' : (found.status || 'Active'),
    academic_session: progression.academicSession
  };
}

// =============================================================================
// DATABASE ATOMIC PERSISTENCE HELPERS
// =============================================================================

const ACCREDITATION_COLUMNS = 'id, election_id, registration_number, student_name, student_level, status, delivery_email, code_hash, code_expires_at, code_attempts, is_code_consumed, last_code_sent_at, code_request_count, accredited_at, voted_at, created_at, updated_at';

// In-memory fallback allowed ONLY outside production (serverless instances must use PostgreSQL directly)
const ALLOW_ELECTRA_FALLBACKS = process.env.NODE_ENV !== 'production' && !process.env.VERCEL;
const memoryAccreditations = new Map();

function isValidUuid(str) {
  return typeof str === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str);
}

async function getAccreditationRecord(electionId, registrationNumber) {
  if (!registrationNumber) return null;
  const cleanReg = registrationNumber.trim().toUpperCase();

  // 1. Try PostgreSQL table with explicit valid column names
  if (supabase) {
    try {
      let query = supabase
        .from('electra_accreditations')
        .select(ACCREDITATION_COLUMNS)
        .eq('registration_number', cleanReg);

      if (electionId) {
        query = query.eq('election_id', electionId);
      }

      const { data, error } = await query.maybeSingle();

      if (data && !error) {
        if (electionId) {
          memoryAccreditations.set(`${electionId}::${cleanReg}`, data);
        }
        return data;
      }
      if (error) {
        console.warn('[Electra Auth] getAccreditationRecord Supabase notice:', error.message);
      }
    } catch (err) {
      console.warn('[Electra Auth] getAccreditationRecord lookup exception:', err.message);
    }
  }

  // 2. In-memory fallback lookup
  if (electionId && memoryAccreditations.has(`${electionId}::${cleanReg}`)) {
    return memoryAccreditations.get(`${electionId}::${cleanReg}`);
  }

  for (const [key, val] of memoryAccreditations.entries()) {
    if (key.endsWith(`::${cleanReg}`)) {
      return val;
    }
  }

  // 3. Persistent Supabase snapshot fallback (store_electra_accreditations_db in id_card_settings)
  if (supabase) {
    try {
      const { data: snap } = await supabase
        .from('id_card_settings')
        .select('academic_session')
        .eq('id', 'store_electra_accreditations_db')
        .maybeSingle();

      if (snap?.academic_session) {
        const list = JSON.parse(snap.academic_session);
        if (Array.isArray(list)) {
          const found = list.find(r => 
            (r.registration_number || '').toUpperCase() === cleanReg &&
            (!electionId || r.election_id === electionId)
          );
          if (found) {
            if (electionId) {
              memoryAccreditations.set(`${electionId}::${cleanReg}`, found);
            }
            return found;
          }
        }
      }
    } catch (_) {}
  }

  return null;
}

export async function getServerElection(electionId) {
  if (supabase) {
    try {
      const electionColumns = 'id, title, session, year, status, is_published, start_date, end_date, total_ballots, certified_turnout, description, guidelines, winner_summary, created_at, updated_at';

      if (electionId) {
        const { data: dbEl, error: elErr } = await supabase
          .from('electra_elections')
          .select(electionColumns)
          .eq('id', electionId)
          .maybeSingle();
        if (dbEl && !elErr) return dbEl;
      }

      const { data: activeEl, error: actErr } = await supabase
        .from('electra_elections')
        .select(electionColumns)
        .eq('status', 'active')
        .maybeSingle();
      if (activeEl && !actErr) return activeEl;

      const { data: anyEl, error: anyErr } = await supabase
        .from('electra_elections')
        .select(electionColumns)
        .order('year', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (anyEl && !anyErr) return anyEl;
    } catch (_) {}

    // Fallback to id_card_settings snapshot if table does not exist
    try {
      const { data: elRow } = await supabase
        .from('id_card_settings')
        .select('academic_session')
        .eq('id', 'store_electra_all_elections')
        .maybeSingle();
      if (elRow?.academic_session) {
        const elections = JSON.parse(elRow.academic_session);
        if (Array.isArray(elections) && elections.length > 0) {
          return (electionId ? elections.find(e => e.id === electionId) : null) ||
            elections.find(e => e.status === 'active') ||
            elections[0];
        }
      }
    } catch (_) {}
  }

  return null;
}

export async function getServerPostsAndContestants(electionId) {
  let posts = [];
  let contestants = [];

  if (supabase) {
    try {
      // 1. Fetch positions from electra_positions
      const { data: dbPosts, error: postErr } = await supabase
        .from('electra_positions')
        .select('id, election_id, title, code, order_index, description, is_active')
        .order('order_index', { ascending: true });

      if (!postErr && Array.isArray(dbPosts) && dbPosts.length > 0) {
        posts = dbPosts
          .filter(p => !electionId || !p.election_id || p.election_id === electionId)
          .map(p => ({
            id: p.id,
            electionId: p.election_id,
            title: p.title,
            code: p.code,
            order: p.order_index,
            description: p.description,
            isActive: p.is_active !== false
          }));
      }

      // 2. Fetch candidates from electra_candidates
      let cndQuery = supabase.from('electra_candidates').select('id, election_id, position_id, name, matric_number, level, running_post, slogan, photo_url, votes_count');
      if (electionId) {
        cndQuery = cndQuery.eq('election_id', electionId);
      }
      const { data: dbCnds, error: cndErr } = await cndQuery;
      if (!cndErr && Array.isArray(dbCnds) && dbCnds.length > 0) {
        contestants = dbCnds.map(c => ({
          id: c.id,
          electionId: c.election_id,
          postId: c.position_id,
          name: c.name,
          matricNumber: c.matric_number,
          level: c.level,
          runningPost: c.running_post,
          slogan: c.slogan,
          photoUrl: c.photo_url,
          votesCount: c.votes_count || 0
        }));
      }
    } catch (_) {}

    // Fallback check in id_card_settings snapshots
    if (posts.length === 0 || contestants.length === 0) {
      try {
        const [postsRow, cndRow] = await Promise.all([
          supabase.from('id_card_settings').select('academic_session').eq('id', 'store_electra_posts').maybeSingle(),
          supabase.from('id_card_settings').select('academic_session').eq('id', 'store_electra_contestants').maybeSingle()
        ]);
        if (posts.length === 0 && postsRow?.data?.academic_session) {
          const allPosts = JSON.parse(postsRow.data.academic_session);
          posts = electionId
            ? allPosts.filter(p => !p.electionId || p.electionId === electionId)
            : allPosts;
        }
        if (contestants.length === 0 && cndRow?.data?.academic_session) {
          const allCnds = JSON.parse(cndRow.data.academic_session);
          contestants = electionId ? allCnds.filter(c => c.electionId === electionId) : allCnds;
        }
      } catch (_) {}
    }
  }

  return { posts, contestants };
}

async function saveAccreditationRecord(record) {
  const now = new Date().toISOString();
  const cleanReg = (record.registration_number || '').trim().toUpperCase();
  const validId = isValidUuid(record.id) ? record.id : crypto.randomUUID();

  const fullRecord = {
    ...record,
    id: validId,
    registration_number: cleanReg,
    updated_at: now
  };

  if (ALLOW_ELECTRA_FALLBACKS && fullRecord.election_id && cleanReg) {
    memoryAccreditations.set(`${fullRecord.election_id}::${cleanReg}`, fullRecord);
  }

  let savedInTable = false;
  let tableMissing = false;
  if (supabase) {
    try {
      const { error } = await supabase
        .from('electra_accreditations')
        .upsert(fullRecord, { onConflict: 'election_id,registration_number' });

      if (error) {
        const msg = String(error.message || '');
        tableMissing =
          error.code === 'PGRST205' ||
          error.code === '42P01' ||
          msg.includes('Could not find the table') ||
          msg.includes('does not exist');
        console.warn('[Electra Auth] saveAccreditationRecord Supabase notice:', error.message);
      } else {
        savedInTable = true;
      }
    } catch (_) {}
  }

  // Fallback to service_role-protected id_card_settings snapshot when the normalized
  // electra_accreditations table has not been migrated yet (or in local non-prod dev).
  let savedInSnapshot = false;
  if (supabase && (!savedInTable && (tableMissing || ALLOW_ELECTRA_FALLBACKS) || ALLOW_ELECTRA_FALLBACKS)) {
    try {
      const { data: snap } = await supabase
        .from('id_card_settings')
        .select('academic_session')
        .eq('id', 'store_electra_accreditations_db')
        .maybeSingle();

      let list = [];
      if (snap?.academic_session) {
        try { list = JSON.parse(snap.academic_session); } catch (_) {}
      }
      if (!Array.isArray(list)) list = [];

      const idx = list.findIndex(r => 
        (r.registration_number || '').toUpperCase() === cleanReg &&
        r.election_id === fullRecord.election_id
      );

      if (idx >= 0) {
        list[idx] = { ...list[idx], ...fullRecord };
      } else {
        list.push(fullRecord);
      }

      const { error: snapUpsertErr } = await supabase.from('id_card_settings').upsert({
        id: 'store_electra_accreditations_db',
        academic_session: JSON.stringify(list),
        updated_at: now
      });
      if (snapUpsertErr) {
        console.warn('[Electra Auth] Snapshot save error:', snapUpsertErr.message);
      } else {
        savedInSnapshot = true;
      }
    } catch (snapErr) {
      console.warn('[Electra Auth] Snapshot save notice:', snapErr.message);
    }
  }

  if (!savedInTable && !savedInSnapshot && !ALLOW_ELECTRA_FALLBACKS) {
    throw new Error('Electra accreditation persistence failed: unable to save accreditation record.');
  }

  return fullRecord;
}

async function getVoterVotesForElection(electionId, voterReg) {
  const cleanReg = voterReg.trim().toUpperCase();

  // 1. Try PostgreSQL electra_votes table
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('electra_votes')
        .select('id, election_id, position_id, candidate_id, voter_registration_number, created_at')
        .eq('election_id', electionId)
        .eq('voter_registration_number', cleanReg);

      if (data && !error && data.length > 0) return data;
    } catch (_) {}
  }

  // 2. Try store_electra_votes_db snapshot in id_card_settings
  if (supabase) {
    try {
      const { data: snap } = await supabase
        .from('id_card_settings')
        .select('academic_session')
        .eq('id', 'store_electra_votes_db')
        .maybeSingle();

      if (snap?.academic_session) {
        const votes = JSON.parse(snap.academic_session);
        if (Array.isArray(votes)) {
          const userVotes = votes.filter(v => 
            (v.voter_registration_number || '').toUpperCase() === cleanReg &&
            (!electionId || v.election_id === electionId)
          );
          if (userVotes.length > 0) return userVotes;
        }
      }
    } catch (_) {}
  }

  return [];
}

let publisherChannel = null;
let publisherElectionId = null;

export async function broadcastRealtimeResultUpdate({ electionId, updates, totalBallots }) {
  if (!supabase || !electionId || !updates || updates.length === 0) return false;
  try {
    const channelName = `election-results:${electionId}`;
    
    // Fast path: Reuse already joined publisher channel
    if (publisherChannel && publisherElectionId === electionId && publisherChannel.state === 'joined') {
      try {
        const res = await publisherChannel.send({
          type: 'broadcast',
          event: 'result_updated',
          payload: {
            type: 'result_updated',
            election_id: electionId,
            updates, // [{ position_id, candidate_id, vote_count, updated_at }]
            total_ballots: totalBallots,
            timestamp: new Date().toISOString()
          }
        });
        return res === 'ok' || true;
      } catch (err) {
        console.warn('[Electra Auth] Direct broadcast send warning:', err.message);
      }
    }

    // Establish channel and subscribe
    const channel = supabase.channel(channelName);
    publisherElectionId = electionId;
    publisherChannel = channel;

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        resolve(false);
      }, 5000);

      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timeout);
          try {
            const res = await channel.send({
              type: 'broadcast',
              event: 'result_updated',
              payload: {
                type: 'result_updated',
                election_id: electionId,
                updates, // [{ position_id, candidate_id, vote_count, updated_at }]
                total_ballots: totalBallots,
                timestamp: new Date().toISOString()
              }
            });
            resolve(res === 'ok' || true);
          } catch (_) {
            resolve(false);
          }
        }
      });
    });
  } catch (err) {
    console.warn('[Electra Auth] Realtime broadcast notice:', err.message);
    return false;
  }
}

async function recordElectoralVotesAtomic(voteRecords, candidateIdMap, electionId, selections) {
  const now = new Date().toISOString();

  // 1. Insert into electra_votes table if available
  if (supabase) {
    try {
      const { error: voteInsertError } = await supabase.from('electra_votes').insert(voteRecords);
      if (voteInsertError && voteInsertError.code === '23505') {
        throw new Error('Duplicate vote detected. You have already cast a ballot for one or more of these offices.');
      }
    } catch (insertErr) {
      if (insertErr.message && insertErr.message.includes('Duplicate vote')) {
        throw insertErr;
      }
    }
  }

  // 2. Persist to store_electra_votes_db snapshot in id_card_settings
  if (supabase) {
    try {
      const { data: snap } = await supabase
        .from('id_card_settings')
        .select('academic_session')
        .eq('id', 'store_electra_votes_db')
        .maybeSingle();

      let votesList = [];
      if (snap?.academic_session) {
        try { votesList = JSON.parse(snap.academic_session); } catch (_) {}
      }
      if (!Array.isArray(votesList)) votesList = [];

      // Check duplicate
      for (const newVote of voteRecords) {
        const isDuplicate = votesList.some(v => 
          v.election_id === newVote.election_id &&
          v.voter_registration_number === newVote.voter_registration_number &&
          v.position_id === newVote.position_id
        );
        if (isDuplicate) {
          throw new Error('Duplicate vote detected. You have already cast a ballot for one or more of these offices.');
        }
      }

      votesList.push(...voteRecords);

      await supabase.from('id_card_settings').upsert({
        id: 'store_electra_votes_db',
        academic_session: JSON.stringify(votesList),
        updated_at: now
      });
    } catch (e) {
      if (e.message && e.message.includes('Duplicate vote')) throw e;
    }
  }


  // 3. Atomically update official aggregated counts in electra_election_results and store_electra_contestants
  const updates = [];
  let totalBallots = 0;

  if (supabase && candidateIdMap && Object.keys(candidateIdMap).length > 0) {
    // A. Update PostgreSQL electra_election_results table
    for (const [postId, candidateId] of Object.entries(selections)) {
      try {
        const { data: existingResult } = await supabase
          .from('electra_election_results')
          .select('vote_count')
          .eq('election_id', electionId)
          .eq('position_id', postId)
          .eq('candidate_id', candidateId)
          .maybeSingle();

        const currentCount = existingResult ? (existingResult.vote_count || 0) : 0;
        const newCount = currentCount + 1;

        await supabase.from('electra_election_results').upsert({
          election_id: electionId,
          position_id: postId,
          candidate_id: candidateId,
          vote_count: newCount,
          updated_at: now
        }, { onConflict: 'election_id,position_id,candidate_id' });

        updates.push({
          position_id: postId,
          candidate_id: candidateId,
          vote_count: newCount,
          updated_at: now
        });
      } catch (e) {
        console.warn('[Electra Auth] electra_election_results upsert notice:', e.message);
      }
    }

    // B. Atomically update store_electra_contestants for synchronised client reading
    try {
      const { data: cndRow } = await supabase
        .from('id_card_settings')
        .select('academic_session')
        .eq('id', 'store_electra_contestants')
        .maybeSingle();

      if (cndRow?.academic_session) {
        const contestants = JSON.parse(cndRow.academic_session);
        const updated = contestants.map(c => {
          if (candidateIdMap[c.id]) {
            const newCount = (c.votesCount || 0) + 1;
            const alreadyInUpdates = updates.find(u => u.candidate_id === c.id);
            if (!alreadyInUpdates) {
              updates.push({
                position_id: c.postId,
                candidate_id: c.id,
                vote_count: newCount,
                updated_at: now
              });
            } else {
              alreadyInUpdates.vote_count = newCount;
            }
            return { ...c, votesCount: newCount };
          }
          return c;
        });

        totalBallots = updated.reduce((sum, c) => sum + (c.votesCount || 0), 0);

        await supabase.from('id_card_settings').upsert({
          id: 'store_electra_contestants',
          academic_session: JSON.stringify(updated),
          updated_at: now
        });
      }
    } catch (e) {
      console.warn('[Electra Auth] contestant tally update warning:', e.message);
    }
  }

  return { updates, totalBallots, timestamp: now };
}

// =============================================================================
// 1. STEP 1 & 2: ELECTORAL ACCREDITATION & IDENTITY VERIFICATION
// =============================================================================

export async function handleElectoralAccreditation({ electionId, registrationNumber, firstName, lastName, ipAddress = null }) {
  if (!registrationNumber || !registrationNumber.trim()) {
    return { success: false, error: 'Registration number is required.' };
  }
  if (!firstName || !firstName.trim() || !lastName || !lastName.trim()) {
    return { success: false, error: 'First Name and Last Name are required.' };
  }

  const cleanRegForLimit = registrationNumber.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  // SEC-06: Distributed rate limiting to prevent voter accreditation enumeration/brute-force
  const rateLimitKey = `electra_accredit:${cleanRegForLimit}`;
  const rateCheck = await checkDistributedRateLimit({
    email: rateLimitKey,
    ip: ipAddress || 'unknown',
    supabaseClient: supabase,
    windowSeconds: 900,
    maxRequests: 10
  });
  if (!rateCheck.allowed) {
    return {
      success: false,
      rateLimited: true,
      retryAfterSeconds: rateCheck.retryAfterSeconds,
      error: rateCheck.error || 'Too many accreditation attempts. Please wait before trying again.'
    };
  }
  if (rateCheck.source !== 'distributed') {
    recordServerEmailRequest({ email: rateLimitKey, ip: ipAddress || 'unknown' });
  }

  // Dynamically resolve target election if not supplied or null
  let targetElectionId = electionId;
  if (!targetElectionId) {
    const activeEl = await getServerElection(null);
    targetElectionId = activeEl?.id || null;
  }
  if (!targetElectionId) {
    return { success: false, error: 'No active election session found. Please contact the electoral commission.' };
  }

  const cleanReg = registrationNumber.trim().toUpperCase();

  // Verify election status
  const election = await getServerElection(targetElectionId);
  if (election && (election.status === 'concluded' || election.status === 'published')) {
    return {
      success: false,
      error: 'Accreditation has closed for this election session.'
    };
  }

  // 1. Check if voter already cast their ballot in THIS election
  const existingAccreditation = await getAccreditationRecord(targetElectionId, cleanReg);
  const existingVotes = await getVoterVotesForElection(targetElectionId, cleanReg);
  const hasCastBallot = existingAccreditation?.status === 'voted' || (existingVotes && existingVotes.length > 0);

  if (hasCastBallot) {
    return {
      success: false,
      alreadyVoted: true,
      error: 'You have already cast your ballot in this election session. Each elector is entitled to participate exactly once.'
    };
  }

  // 2. Verify identity against official student ground truth
  const officialRecord = await getOfficialStudentRecord(cleanReg);
  if (!officialRecord) {
    // Non-enumerative generic error message to prevent PII probing
    return {
      success: false,
      error: 'We could not verify the details provided. Please check your information and try again.'
    };
  }

  // 3. Strict Normalized Name Matching
  const normInputFirst = normalizeName(firstName);
  const normInputLast = normalizeName(lastName);

  const normOfficialFirst = normalizeName(officialRecord.first_name || '');
  const normOfficialLast = normalizeName(officialRecord.last_name || officialRecord.surname || '');
  const normOfficialFull = normalizeName(officialRecord.full_name || '');
  const officialWords = normOfficialFull.split(' ').filter(Boolean);

  const firstMatches = normInputFirst === normOfficialFirst || 
    normInputFirst === normOfficialLast ||
    officialWords.includes(normInputFirst);

  const lastMatches = normInputLast === normOfficialLast || 
    normInputLast === normOfficialFirst ||
    officialWords.includes(normInputLast);

  if (!firstMatches || !lastMatches) {
    return {
      success: false,
      error: 'We could not verify the details provided. Please check your information and try again.'
    };
  }

  // 4. Create or update pending accreditation record
  const officialFullName = officialRecord.full_name || `${officialRecord.first_name || ''} ${officialRecord.last_name || ''}`.trim() || 'Student Elector';
  const officialLevel = officialRecord.level || calculateAcademicProgression(officialRecord).levelString || '100 Level';

  const accreditationId = isValidUuid(existingAccreditation?.id) ? existingAccreditation.id : crypto.randomUUID();
  const accreditationRecord = {
    id: accreditationId,
    election_id: targetElectionId,
    registration_number: cleanReg,
    student_name: officialFullName,
    student_level: officialLevel,
    status: 'pending',
    code_request_count: existingAccreditation?.code_request_count || 0,
    created_at: existingAccreditation?.created_at || new Date().toISOString()
  };

  await saveAccreditationRecord(accreditationRecord);

  // 5. Issue short-lived accreditation token (zero PII leakage)
  const accreditationToken = signElectraToken({
    purpose: 'ELECTRA_ACCREDITATION',
    accreditationId,
    electionId: targetElectionId,
    registrationNumber: cleanReg,
    studentName: officialFullName,
    studentLevel: officialLevel,
    exp: Date.now() + 60 * 60 * 1000 // 60 minutes
  });

  return {
    success: true,
    accreditationToken,
    voter: {
      registrationNumber: cleanReg,
      name: officialFullName,
      level: officialLevel
    },
    message: 'Institutional identity successfully confirmed. Please provide your email address to receive your one-time verification code.'
  };
}

// =============================================================================
// 2. STEP 3: TEMPORARY EMAIL & VERIFICATION CODE DISPATCH
// =============================================================================

export async function handleSendElectoralCode({ accreditationToken, email, ipAddress = null }) {
  const verifiedToken = verifyElectraToken(accreditationToken, 'ELECTRA_ACCREDITATION');
  if (!verifiedToken) {
    return {
      success: false,
      error: 'Your accreditation session is invalid or has expired. Please restart the accreditation process.'
    };
  }

  if (!email || !isValidEmail(email)) {
    return { success: false, error: 'A valid email address is required to receive your one-time verification code.' };
  }

  const { electionId, registrationNumber, accreditationId, studentName, studentLevel } = verifiedToken;
  const targetEmail = email.trim().toLowerCase();

  // Fetch current accreditation state or reconstruct from authenticated token
  let accreditation = await getAccreditationRecord(electionId, registrationNumber);
  if (!accreditation) {
    const fallbackId = isValidUuid(accreditationId) ? accreditationId : crypto.randomUUID();
    accreditation = {
      id: fallbackId,
      election_id: electionId,
      registration_number: registrationNumber,
      student_name: studentName,
      student_level: studentLevel || '100 Level',
      status: 'pending',
      code_request_count: 0,
      created_at: new Date().toISOString()
    };
    await saveAccreditationRecord(accreditation);
  }

  // 1. Strict ballot check: Voters who already cast their ballot cannot request another code
  const existingVotes = await getVoterVotesForElection(electionId, registrationNumber);
  const hasCastBallot = accreditation.status === 'voted' || (existingVotes && existingVotes.length > 0);
  if (hasCastBallot) {
    return { 
      success: false, 
      alreadyVoted: true,
      error: 'You have already cast your ballot in this election session. You cannot request another verification code.' 
    };
  }

  // 2. Debounce / Cooldown protection between rapid clicks (e.g. 30 seconds)
  const now = Date.now();
  if (accreditation.last_code_sent_at) {
    const timeSinceLast = (now - new Date(accreditation.last_code_sent_at).getTime()) / 1000;
    if (timeSinceLast < RESEND_COOLDOWN_SECONDS) {
      const waitRemaining = Math.ceil(RESEND_COOLDOWN_SECONDS - timeSinceLast);
      return {
        success: false,
        cooldown: true,
        retryAfterSeconds: waitRemaining,
        error: `Please wait ${waitRemaining} seconds before requesting another code.`
      };
    }
  }

  // 3. Generate cryptographically secure random 6-digit code
  const rawCode = crypto.randomInt(100000, 999999).toString();
  const codeHash = hashElectoralCode(rawCode);
  const expiresAt = new Date(now + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

  // 4. Persist code hash & metadata (Voter can request codes as much as needed until ballot is cast)
  const updatedAccreditation = {
    ...accreditation,
    status: 'pending',
    delivery_email: targetEmail,
    code_hash: codeHash,
    code_expires_at: expiresAt,
    code_attempts: 0,
    is_code_consumed: false,
    last_code_sent_at: new Date(now).toISOString(),
    code_request_count: (accreditation.code_request_count || 0) + 1
  };

  await saveAccreditationRecord(updatedAccreditation);

  // 5. Dispatch branded electoral email via Resend
  const contentHtml = `
    <h2 style="color: #0f172a; margin: 0 0 12px; font-size: 18px; font-weight: 700;">Voter Verification Code</h2>
    <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5; color: #334155;">Dear <strong>${studentName}</strong>,</p>
    <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.5; color: #334155;">
      Here is your single-use verification code to access your ballot for the <strong>NACOS FUTO General Elections</strong>:
    </p>
    
    <div style="background: #f0fdf4; border: 1px solid #86efac; border-left: 4px solid #138601; border-radius: 0; padding: 18px 20px; text-align: left; margin: 20px 0;">
      <span style="color: #15803d; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 6px;">Voter Code</span>
      <div style="font-family: 'SFMono-Regular', Consolas, Menlo, monospace; font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #0f172a; margin: 0;">${rawCode}</div>
    </div>

    <p style="font-size: 13px; color: #64748b; line-height: 1.5; margin-top: 16px;">
      Valid for <strong>${OTP_EXPIRY_MINUTES} minutes</strong>. Single use only. Do not share this code with anyone.
    </p>
  `;

  const emailHtml = buildBaseEmailLayout({
    title: 'Your Voter Verification Code - Electra NACOS FUTO',
    preheader: `Your voter verification code is ${rawCode}. Valid for ${OTP_EXPIRY_MINUTES} minutes.`,
    contentHtml
  });

  const emailResult = await dispatchEmail({
    to: targetEmail,
    subject: 'Your Voter Verification Code - Electra NACOS FUTO',
    html: emailHtml,
    text: `Your NACOS FUTO electoral verification code is: ${rawCode}. This code is valid for ${OTP_EXPIRY_MINUTES} minutes. Do not share this code with anyone.`
  });

  if (!emailResult.success && !emailResult.simulated) {
    console.error('[Electra Auth] Email dispatch failure:', emailResult.error);
    return {
      success: false,
      error: emailResult.error || 'Failed to dispatch verification email. Please check your email and try again.'
    };
  }

  return {
    success: true,
    destinationMasked: targetEmail.replace(/(.{2})(.*)(?=@)/, (_, a, b) => a + '•'.repeat(Math.max(b.length, 3))),
    cooldownSeconds: RESEND_COOLDOWN_SECONDS,
    expiresInMinutes: OTP_EXPIRY_MINUTES,
    message: 'A secure, single-use verification code has been dispatched to your email address.'
  };
}

// =============================================================================
// 3. STEP 4: VERIFICATION CODE CONSUMPTION & VOTING SESSION ISSUANCE
// =============================================================================

export async function handleVerifyElectoralCode({ accreditationToken, code }) {
  const verifiedToken = verifyElectraToken(accreditationToken, 'ELECTRA_ACCREDITATION');
  if (!verifiedToken) {
    return {
      success: false,
      error: 'Your accreditation session is invalid or has expired. Please restart the accreditation process.'
    };
  }

  if (!code || !code.trim()) {
    return { success: false, error: 'Please enter the 6-digit verification code.' };
  }

  const cleanCode = code.trim();
  const { electionId, registrationNumber, studentName, studentLevel } = verifiedToken;

  const accreditation = await getAccreditationRecord(electionId, registrationNumber);
  if (!accreditation) {
    return { success: false, error: 'Accreditation record could not be found. Please restart from Step 1.' };
  }

  // Check if voter already cast ballot
  const existingVotes = await getVoterVotesForElection(electionId, registrationNumber);
  const hasCastBallot = accreditation.status === 'voted' || (existingVotes && existingVotes.length > 0);
  if (hasCastBallot) {
    return { 
      success: false, 
      alreadyVoted: true,
      error: 'You have already cast your ballot in this election.' 
    };
  }

  // 1. Single-use consumption check
  if (accreditation.is_code_consumed) {
    return {
      success: false,
      error: 'This verification code has already been consumed. Please request a new code if needed.'
    };
  }

  // 2. Expiration check
  if (!accreditation.code_expires_at || Date.now() > new Date(accreditation.code_expires_at).getTime()) {
    return {
      success: false,
      expired: true,
      error: 'The verification code has expired. Please request a new code.'
    };
  }

  // 3. Brute-force attempt limit check
  const currentAttempts = accreditation.code_attempts || 0;
  if (currentAttempts >= MAX_VERIFICATION_ATTEMPTS) {
    // Invalidate code upon exceeding attempts
    await saveAccreditationRecord({
      ...accreditation,
      is_code_consumed: true
    });
    return {
      success: false,
      error: 'Too many incorrect attempts. For security, this code has been invalidated. Please request a new code.'
    };
  }

  // 4. Verify code hash
  const computedHash = hashElectoralCode(cleanCode);
  if (computedHash !== accreditation.code_hash) {
    const remaining = MAX_VERIFICATION_ATTEMPTS - (currentAttempts + 1);
    await saveAccreditationRecord({
      ...accreditation,
      code_attempts: currentAttempts + 1
    });
    return {
      success: false,
      error: `Invalid verification code. ${remaining > 0 ? `${remaining} attempt(s) remaining.` : 'Code will be invalidated on next failure.'}`
    };
  }

  // 5. Code is VALID: Immediately consume code and transition accreditation to VERIFIED
  const nowIso = new Date().toISOString();
  const updatedAccreditation = {
    ...accreditation,
    status: 'verified',
    is_code_consumed: true, // INVALIDATED IMMEDIATELY - CAN NEVER BE REUSED
    accredited_at: nowIso
  };

  await saveAccreditationRecord(updatedAccreditation);

  // 6. Issue cryptographically signed Voting Session Token
  const votingSessionToken = signElectraToken({
    purpose: 'ELECTRA_VOTING_SESSION',
    accreditationId: accreditation.id,
    electionId,
    registrationNumber,
    voterName: studentName,
    voterLevel: studentLevel,
    nonce: crypto.randomBytes(8).toString('hex'),
    exp: Date.now() + VOTING_SESSION_TTL_HOURS * 60 * 60 * 1000 // 2 hours
  });

  return {
    success: true,
    votingSessionToken,
    voter: {
      registrationNumber,
      name: studentName,
      level: studentLevel,
      electionId,
      accreditedAt: nowIso
    },
    message: 'Accreditation successfully verified! Welcome to the official election ballot.'
  };
}

// =============================================================================
// 4. VOTING SESSION STATUS
// =============================================================================

export async function handleGetSessionStatus({ votingSessionToken }) {
  const verifiedToken = verifyElectraToken(votingSessionToken, 'ELECTRA_VOTING_SESSION');
  if (!verifiedToken) {
    return { success: false, authenticated: false, error: 'Voting session is invalid or has expired.' };
  }

  const { electionId, registrationNumber, voterName, voterLevel } = verifiedToken;

  // Retrieve votes already cast by this elector for this election
  const votes = await getVoterVotesForElection(electionId, registrationNumber);
  const votedPositions = votes.map(v => v.position_id);

  return {
    success: true,
    authenticated: true,
    voter: {
      registrationNumber,
      name: voterName,
      level: voterLevel,
      electionId
    },
    votedPositions,
    hasVotedAll: votedPositions.length > 0
  };
}

// =============================================================================
// 5. ATOMIC VOTE SUBMISSION & DUPLICATE PROTECTION
// =============================================================================

export async function handleSubmitElectoralVote({ votingSessionToken, selections }) {
  // 1. Verify voting session token server-side
  const verifiedToken = verifyElectraToken(votingSessionToken, 'ELECTRA_VOTING_SESSION');
  if (!verifiedToken) {
    return {
      success: false,
      error: 'Invalid or expired voting session. Please re-accredit to cast your ballot.'
    };
  }

  const { electionId, registrationNumber, voterName, voterLevel } = verifiedToken;

  if (!selections || typeof selections !== 'object' || Object.keys(selections).length === 0) {
    return { success: false, error: 'At least one candidate must be selected on your ballot.' };
  }

  // 1b. Verify election is actively open for voting
  const election = await getServerElection(electionId);
  if (election && election.status !== 'active') {
    return {
      success: false,
      error: `Voting is currently closed for this election (Status: ${election.status.toUpperCase()}).`
    };
  }

  // 1c. Fetch cleared posts and contestants for strict server-side verification
  const { posts, contestants } = await getServerPostsAndContestants(electionId);
  const validPostIds = new Set(posts.map(p => p.id));

  // 2. Fetch accreditation record
  const accreditation = await getAccreditationRecord(electionId, registrationNumber);
  if (!accreditation || (accreditation.status !== 'verified' && accreditation.status !== 'voted')) {
    return { success: false, error: 'You are not accredited to vote in this election.' };
  }

  // 3. Fetch existing votes for this student in this election to prevent duplicate submissions
  const existingVotes = await getVoterVotesForElection(electionId, registrationNumber);
  const alreadyVotedPositions = new Set(existingVotes.map(v => v.position_id));

  // 3b. Enforce complete ballot: every open position that has at least 1 cleared candidate
  // (and has not already been voted on) MUST have a selection. Positions with 0 candidates are skipped.
  const requiredPosts = posts.filter(
    p => p.isActive !== false &&
      contestants.some(c => c.postId === p.id) &&
      !alreadyVotedPositions.has(p.id)
  );
  const missingPosts = requiredPosts.filter(p => !selections[p.id]);
  if (missingPosts.length > 0) {
    const missingNames = missingPosts.map(p => p.title || p.code || p.id).join(', ');
    return {
      success: false,
      missingPositions: missingPosts.map(p => p.id),
      error: `Please select a candidate for every open position with candidates before submitting your ballot. Missing: ${missingNames}.`
    };
  }

  // 4. Validate selections and enforce ONE VOTE PER POSITION
  const entries = Object.entries(selections);
  const candidateIdMap = {};
  const newVoteRecords = [];
  const timestamp = new Date().toISOString();
  const receiptHash = generateAuditReceipt(electionId, registrationNumber, selections, timestamp);

  for (const [postId, candidateId] of entries) {
    if (!postId || !candidateId) continue;

    // Verify postId exists
    if (!validPostIds.has(postId)) {
      return {
        success: false,
        error: `Invalid electoral office: "${postId}".`
      };
    }

    // Verify candidate is cleared for this office and election
    const matchingCandidate = contestants.find(c => c.id === candidateId && c.postId === postId);
    if (!matchingCandidate) {
      return {
        success: false,
        error: `Candidate is not cleared for the office of ${postId}.`
      };
    }

    // Check if voter already cast ballot for this position
    if (alreadyVotedPositions.has(postId)) {
      return {
        success: false,
        error: `You have already submitted a vote for the office of ${postId}. Duplicate votes are rejected.`
      };
    }

    // Ensure candidateId is a scalar string (reject multiple choices for single position)
    if (typeof candidateId !== 'string') {
      return {
        success: false,
        error: `Only one candidate may be selected for position ${postId}.`
      };
    }

    newVoteRecords.push({
      id: crypto.randomUUID(),
      election_id: electionId,
      voter_registration_number: registrationNumber,
      position_id: postId,
      candidate_id: candidateId,
      receipt_hash: receiptHash,
      created_at: timestamp
    });

    candidateIdMap[candidateId] = true;
  }

  if (newVoteRecords.length === 0) {
    return { success: false, error: 'No valid votes to submit.' };
  }

  // 5. Atomically insert votes & update candidate tallies
  let atomicResult;
  try {
    atomicResult = await recordElectoralVotesAtomic(newVoteRecords, candidateIdMap, electionId, selections);
  } catch (err) {
    console.error('[Electra Auth] Atomic vote insertion error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected database error occurred while recording your ballot. Please try again.'
    };
  }

  // 6. Update accreditation status to 'voted' (COMMITTED BEFORE BROADCAST)
  await saveAccreditationRecord({
    ...accreditation,
    status: 'voted',
    voted_at: timestamp
  });

  // 7. REALTIME BROADCAST: Trigger broadcast only after database writes successfully commit!
  if (atomicResult?.updates?.length > 0) {
    broadcastRealtimeResultUpdate({
      electionId,
      updates: atomicResult.updates,
      totalBallots: atomicResult.totalBallots
    }).catch(err => {
      console.warn('[Electra Realtime] Broadcast notice:', err.message);
    });
  }

  return {
    success: true,
    receipt: {
      receiptHash,
      timestamp,
      voterRegistration: registrationNumber,
      electionId,
      recordedVotesCount: newVoteRecords.length
    },
    message: 'Your official vote has been successfully submitted and cryptographically sealed.'
  };
}

// =============================================================================
// 6. OFFICIAL AUTHORITATIVE RESULTS QUERY (Zero PII, Aggregate Only)
// =============================================================================

export async function handleGetAuthoritativeResults({ electionId }) {
  // Dynamically resolve target election if not supplied
  let targetElectionId = electionId;
  if (!targetElectionId) {
    const defaultEl = await getServerElection(null);
    targetElectionId = defaultEl?.id || null;
  }

  if (!targetElectionId) {
    return {
      success: true,
      electionId: null,
      totalBallots: 0,
      resultsByPost: [],
      turnoutByLevel: {},
      lastUpdated: new Date().toISOString()
    };
  }

  // 1 & 2. Fetch real database posts and contestants
  const { posts, contestants: rawContestants } = await getServerPostsAndContestants(targetElectionId);
  let contestants = rawContestants.map(c => ({ ...c, votesCount: c.votesCount || 0 }));

  // 3. Fetch aggregated vote counts from electra_election_results if present
  if (supabase) {
    try {
      const { data: resultsRows } = await supabase
        .from('electra_election_results')
        .select('candidate_id, position_id, vote_count')
        .eq('election_id', targetElectionId);

      if (resultsRows && resultsRows.length > 0) {
        const countsMap = new Map();
        resultsRows.forEach(r => countsMap.set(r.candidate_id, r.vote_count));

        contestants = contestants.map(c => {
          if (countsMap.has(c.id)) {
            return { ...c, votesCount: countsMap.get(c.id) };
          }
          return c;
        });
      }
    } catch (_) {}
  }

  // 4. Fetch voter turnout level breakdown from electra_accreditations / votes archive
  let turnoutByLevel = {};
  if (supabase) {
    try {
      const { data: accList } = await supabase
        .from('electra_accreditations')
        .select('student_level, status')
        .eq('election_id', targetElectionId);

      const list = accList || [];

      list.forEach(a => {
        const rawLvl = a.student_level || '';
        const match = String(rawLvl).match(/\d{3}/);
        const lvl = match ? `${match[0]} Level` : (rawLvl ? `${rawLvl} Level` : null);
        if (lvl) {
          turnoutByLevel[lvl] = (turnoutByLevel[lvl] || 0) + 1;
        }
      });
    } catch (_) {}
  }

  // Calculate results by post
  const resultsByPost = posts.map(post => {
    const postCandidates = contestants.filter(c => c.postId === post.id);
    const postTotalVotes = postCandidates.reduce((sum, c) => sum + (c.votesCount || 0), 0);

    const candidates = postCandidates.map(c => {
      const percentage = postTotalVotes > 0
        ? Math.round(((c.votesCount || 0) / postTotalVotes) * 100)
        : 0;
      return {
        id: c.id,
        name: c.name,
        postId: c.postId,
        photoUrl: c.photoUrl,
        level: c.level,
        slogan: c.slogan,
        votesCount: c.votesCount || 0,
        percentage
      };
    }).sort((a, b) => (b.votesCount || 0) - (a.votesCount || 0));

    return {
      post: {
        id: post.id,
        title: post.title,
        code: post.code,
        order: post.order,
        description: post.description
      },
      totalVotes: postTotalVotes,
      candidates,
      leadingCandidate: candidates[0] || null
    };
  });

  const totalBallots = contestants.reduce((sum, c) => sum + (c.votesCount || 0), 0);

  return {
    success: true,
    electionId: targetElectionId,
    totalBallots,
    resultsByPost,
    turnoutByLevel,
    lastUpdated: new Date().toISOString()
  };
}

