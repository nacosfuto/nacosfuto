/**
 * NACOS FUTO: Client-Side Universal Payments Service
 * Interfaces with the authoritative Bachs serverless endpoints and Supabase
 */

import { supabase } from './client.js';
import { invalidateStudentDataCache } from './studentDataCache.js';

export const PAYMENT_TYPES = {
  ID_CARD: 'ID_CARD',
  DEPARTMENTAL_DUES: 'DEPARTMENTAL_DUES',
  EVENT_TICKET: 'EVENT_TICKET',
  RESOURCE: 'RESOURCE',
  MERCHANDISE: 'MERCHANDISE',
  DONATION: 'DONATION',
  CUSTOM: 'CUSTOM'
};

/**
 * Initiates an authoritative Bachs payment checkout session
 */
export async function initiatePaymentCheckout({
  paymentType = PAYMENT_TYPES.ID_CARD,
  title,
  student,
  customer,
  metadata = {},
  returnBaseUrl = typeof window !== 'undefined' ? window.location.origin : '',
  redirectPath,
  cancelPath,
  amountOverride
}) {
  try {
    const endpoint = paymentType === PAYMENT_TYPES.ID_CARD
      ? '/api/payments/id-card/create-checkout'
      : paymentType === PAYMENT_TYPES.DEPARTMENTAL_DUES
      ? '/api/payments/dues/create-checkout'
      : '/api/payments/create-checkout';

    const resp = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        paymentType,
        title,
        student,
        customer,
        metadata,
        returnBaseUrl,
        redirectPath,
        cancelPath,
        amountOverride
      })
    });

    const data = await resp.json();
    if (!resp.ok || data.error) {
      return {
        error: data.error || 'Failed to initialize payment checkout session.',
        alreadyPaid: data.alreadyPaid || false,
        payment: data.payment || null
      };
    }

    return {
      success: true,
      checkoutUrl: data.checkoutUrl,
      reference: data.reference,
      paymentId: data.paymentId,
      amount: data.amount,
      currency: data.currency,
      paymentType: data.paymentType
    };
  } catch (err) {
    console.error('[Payment Service Error]:', err);
    return { error: 'Network error contacting payment service. Please try again.' };
  }
}

/**
 * Verifies transaction status with the server and Bachs gateway
 */
export async function verifyPaymentStatus({ reference, paymentType, registrationNumber, studentId }) {
  if (!reference && !registrationNumber && !studentId) {
    return { isPaid: false, status: 'unknown' };
  }

  try {
    const params = new URLSearchParams();
    if (reference) params.set('reference', reference);
    if (paymentType) params.set('paymentType', paymentType);
    if (registrationNumber) params.set('registrationNumber', registrationNumber);
    if (studentId) params.set('studentId', studentId);

    const resp = await fetch(`/api/payments/status?${params.toString()}`, {
      credentials: 'include'
    });
    if (resp.ok) {
      const result = await resp.json();
      if (result && (result.isPaid || result.status === 'successful')) {
        try {
          invalidateStudentDataCache(registrationNumber || result.payment?.registration_number);
        } catch (_) {}
      }
      return result;
    }
  } catch (err) {
    console.warn('[Payment Status Check Warning]:', err.message);
  }

  // Fallback direct check against Supabase
  try {
    if (supabase) {
      let query = supabase.from('payments').select('id, student_id, registration_number, payment_type, provider, amount, currency, status, reference, paid_at, created_at, metadata');
      if (reference) query = query.eq('reference', reference);
      else if (registrationNumber) {
        const cleanReg = String(registrationNumber).replace(/[\/\s\-]/g, '').trim().toUpperCase();
        const digits = cleanReg.replace(/\D/g, '');
        const variants = [`registration_number.eq.${cleanReg}`, `matric_number.eq.${cleanReg}`];
        if (digits && digits !== cleanReg) {
          variants.push(`registration_number.eq.${digits}`);
          variants.push(`matric_number.eq.${digits}`);
        }
        query = query.or(variants.join(','));
        if (paymentType) query = query.eq('payment_type', paymentType);
      }
      const { data } = await query.order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (data) {
        if (data.status === 'successful') {
          try {
            invalidateStudentDataCache(registrationNumber || data.registration_number);
          } catch (_) {}
        }
        return {
          status: data.status,
          isPaid: data.status === 'successful',
          reference: data.reference,
          amount: data.amount,
          currency: data.currency,
          payment: data
        };
      }
    }
  } catch (dbErr) {}

  return { isPaid: false, status: 'unknown' };
}

import { 
  getActiveAcademicSession, 
  parseSessionYears, 
  getActiveAcademicYearStart, 
  setActiveAcademicSession 
} from '@nacos/config/academic';
import { publishRealtimeSync } from './realtimeSync.js';

const DUES_SETTINGS_KEY = 'nacos_dues_settings_db';

/**
 * Dynamically retrieves the departmental dues fee configured by admin
 */
export async function getDuesSettings() {
  const defaultSettings = {
    id: 'dues',
    dues_amount: null,
    academic_session: getActiveAcademicSession(),
    is_open: true,
    updated_at: new Date().toISOString()
  };

  if (supabase) {
    try {
      // 1. Primary check: id_card_settings for dues row
      const { data: duesRow, error } = await supabase
        .from('id_card_settings')
        .select('id, id_card_fee, academic_session, is_application_open, updated_at')
        .eq('id', 'dues')
        .maybeSingle();

      if (!error && duesRow && duesRow.id_card_fee && !isNaN(Number(duesRow.id_card_fee))) {
        if (duesRow.academic_session && typeof duesRow.academic_session === 'string' && duesRow.academic_session.includes('/')) {
          const p = parseSessionYears(duesRow.academic_session);
          if (p.startYear && p.startYear !== getActiveAcademicYearStart()) {
            setActiveAcademicSession(p.startYear);
          }
        }
        const rawSession = duesRow.academic_session || getActiveAcademicSession();
        const cleanSession = typeof rawSession === 'string' ? rawSession : (rawSession?.sessionName || getActiveAcademicSession());
        const resolved = {
          id: 'dues',
          dues_amount: Number(duesRow.id_card_fee),
          academic_session: cleanSession,
          is_open: duesRow.is_application_open ?? true,
          updated_at: duesRow.updated_at
        };
        try {
          localStorage.setItem(DUES_SETTINGS_KEY, JSON.stringify(resolved));
        } catch (_) {}
        return resolved;
      }

      // 2. Secondary check: public.payment_fees table
      const { data: feeRow } = await supabase
        .from('payment_fees')
        .select('id, fee_key, amount, currency, is_active, updated_at')
        .or('fee_key.eq.departmental_dues,fee_key.eq.dues')
        .eq('is_active', true)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (feeRow && feeRow.amount && !isNaN(Number(feeRow.amount))) {
        return {
          id: 'dues',
          dues_amount: Number(feeRow.amount),
          academic_session: feeRow.academic_session || getActiveAcademicSession(),
          is_open: true,
          updated_at: feeRow.updated_at
        };
      }
    } catch (err) {
      console.warn('[Dues Settings Fetch Warning]:', err.message);
    }
  }

  // 3. Client fetch from server fee resolver if running in browser
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch('/api/payments/fees?feeKey=departmental_dues', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.amount != null && !isNaN(Number(json.amount)) && Number(json.amount) > 0) {
          return {
            id: 'dues',
            dues_amount: Number(json.amount),
            academic_session: getActiveAcademicSession(),
            is_open: true,
            updated_at: new Date().toISOString()
          };
        }
      }
    } catch (_) {}
  }

  return defaultSettings;
}

export const getDepartmentalDuesFee = getDuesSettings;

/**
 * Authoritatively updates the departmental dues fee configured by admin
 */
export async function updateDuesFee(amount, academicSession = null) {
  const num = Number(amount);
  if (isNaN(num) || num <= 0) {
    return { error: 'Please enter a valid positive fee amount.' };
  }

  const targetSession = String(academicSession || getActiveAcademicSession()).trim();
  const now = new Date().toISOString();
  const settings = {
    id: 'dues',
    dues_amount: num,
    academic_session: targetSession,
    is_open: true,
    updated_at: now
  };

  try {
    if (supabase) {
      // 1. Live Supabase id_card_settings table (id: 'dues')
      const { error: duesErr } = await supabase
        .from('id_card_settings')
        .upsert({
          id: 'dues',
          id_card_fee: num,
          academic_session: targetSession,
          is_application_open: true,
          updated_at: now
        });

      if (duesErr) {
        console.error('[Dues Settings Database Error]:', duesErr);
        return { error: `Database error: ${duesErr.message}` };
      }

      // 2. Also keep academic session synchronized on default settings row
      try {
        await supabase
          .from('id_card_settings')
          .update({ academic_session: targetSession, updated_at: now })
          .eq('id', 'default');
      } catch (_) {}

      // 3. Keep payment_fees table in sync
      try {
        await supabase
          .from('payment_fees')
          .update({ amount: num, updated_at: now })
          .eq('fee_key', 'departmental_dues');
      } catch (_) {}
    }
  } catch (err) {
    console.error('[Dues Settings Sync Error]:', err);
    return { error: err.message || 'Failed to update dues in database' };
  }

  try {
    localStorage.setItem(DUES_SETTINGS_KEY, JSON.stringify(settings));
    invalidateStudentDataCache();
    publishRealtimeSync('dues-settings', settings);
  } catch (e) {}

  return { success: true, settings };
}

/**
 * Universal dynamic fee getter for ANY future payment type
 */
export async function getPaymentFee(feeKey, session = null) {
  const key = String(feeKey || 'id_card').trim().toLowerCase();
  const targetSession = String(session || getActiveAcademicSession()).trim();

  try {
    if (supabase) {
      // 1. Check payment_fees table
      const { data: feeRow } = await supabase
        .from('payment_fees')
        .select('amount')
        .eq('fee_key', key)
        .eq('academic_session', targetSession)
        .eq('is_active', true)
        .maybeSingle();

      if (feeRow?.amount && !isNaN(Number(feeRow.amount))) {
        return Number(feeRow.amount);
      }

      // 2. Fallback to id_card_settings
      const rowId = (key === 'id_card' || key === 'idcard') ? 'default' : key;
      const { data } = await supabase
        .from('id_card_settings')
        .select('id, id_card_fee')
        .eq('id', rowId)
        .maybeSingle();

      if (data?.id_card_fee && !isNaN(Number(data.id_card_fee))) {
        return Number(data.id_card_fee);
      }
    }
  } catch (e) {}

  return null;
}

/**
 * Universal dynamic fee setter for ANY future payment type
 */
export async function updatePaymentFee(feeKey, amount, label = '', session = null) {
  const key = String(feeKey || '').trim().toLowerCase();
  const num = Number(amount);
  if (!key || isNaN(num) || num <= 0) {
    return { error: 'Invalid fee key or amount.' };
  }

  const targetSession = String(session || getActiveAcademicSession()).trim();
  const rowId = (key === 'id_card' || key === 'idcard') ? 'default' : key;
  const now = new Date().toISOString();
  try {
    if (supabase) {
      await supabase
        .from('id_card_settings')
        .upsert({
          id: rowId,
          id_card_fee: num,
          academic_session: targetSession,
          is_application_open: true,
          updated_at: now
        });

      await supabase
        .from('payment_fees')
        .upsert({
          fee_key: key,
          fee_name: label || key.toUpperCase(),
          academic_session: targetSession,
          amount: num,
          currency: 'NGN',
          is_active: true,
          updated_at: now
        }, { onConflict: 'fee_key,academic_session' });
    }
    invalidateStudentDataCache();
    if (key.includes('due')) {
      publishRealtimeSync('dues-settings', {
        id: 'dues',
        dues_amount: num,
        academic_session: targetSession,
        is_open: true,
        updated_at: now
      });
    } else if (rowId === 'default') {
      publishRealtimeSync('id-card-settings', {
        id: 'default',
        id_card_fee: num,
        academic_session: targetSession,
        is_application_open: true,
        updated_at: now
      });
    }
    return { success: true, feeKey: key, amount: num, academicSession: targetSession };
  } catch (err) {
    return { error: err.message };
  }
}

/**
 * Authoritatively fetch dues payments from Supabase payments ledger (optionally scoped to an academic session)
 */
export async function adminGetAllDuesPayments(session = null) {
  if (!supabase) return [];
  try {
    let allDues = [];
    let page = 0;
    const pageSize = 1000;
    const targetSession = session && typeof session === 'object' ? session.sessionName : session;

    while (true) {
      let query = supabase
        .from('payments')
        .select('id, student_id, registration_number, payment_type, provider, amount, currency, status, reference, paid_at, created_at, updated_at, metadata')
        .eq('payment_type', 'DEPARTMENTAL_DUES')
        .order('created_at', { ascending: false });

      if (targetSession && typeof targetSession === 'string') {
        const cleanSession = targetSession.trim();
        query = query.or(`metadata->>academic_session.eq.${cleanSession},metadata->>academicSession.eq.${cleanSession}`);
      }

      const { data, error } = await query.range(page * pageSize, (page + 1) * pageSize - 1);

      if (error) {
        console.warn('[Dues Payments Ledger Fetch Warning]:', error.message);
        break;
      }
      if (!data || data.length === 0) break;
      allDues.push(...data);
      if (data.length < pageSize) break;
      page++;
    }

    // Normalize top-level academic_session and level if only present in metadata
    return allDues.map(p => ({
      ...p,
      academic_session: p.metadata?.academic_session || p.metadata?.academicSession || '2026/2027',
      level: p.metadata?.level || '100 Level'
    }));
  } catch (err) {
    console.error('[Dues Payments Ledger Error]:', err);
    return [];
  }
}

/**
 * Authoritatively clear a student's departmental dues manually (e.g. Bursary Teller, POS, Exemption)
 */
export async function adminManuallyClearDues({
  studentId,
  registrationNumber,
  studentName = 'Student',
  studentEmail = '',
  amount = null,
  academicSession = null,
  level = 'All',
  paymentMethod = 'MANUAL_BURSARY',
  reference = null,
  note = 'Manually cleared by portal administrator'
}) {
  const regNo = String(registrationNumber || '').trim().toUpperCase();
  const stId = String(studentId || regNo || `cust_${Date.now()}`);
  const targetSession = String(academicSession || getActiveAcademicSession()).trim();
  const now = new Date().toISOString();
  let numAmount = Number(amount);
  if (!numAmount || isNaN(numAmount)) {
    const duesFeeObj = await getDepartmentalDuesFee(targetSession);
    numAmount = Number(duesFeeObj?.dues_amount) || 0;
  }
  const payRef = reference || `NACOS-DUES-MANUAL-${regNo || Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

  try {
    if (supabase) {
      // 1. Insert or update in public.payments table (session and level stored authoritatively in metadata)
      const { data: paymentRecord, error: payErr } = await supabase
        .from('payments')
        .upsert({
          student_id: stId,
          registration_number: regNo,
          payment_type: 'DEPARTMENTAL_DUES',
          provider: paymentMethod,
          amount: numAmount,
          currency: 'NGN',
          status: 'successful',
          reference: payRef,
          paid_at: now,
          created_at: now,
          updated_at: now,
          metadata: {
            customer_name: studentName,
            customer_email: studentEmail,
            academic_session: targetSession,
            academicSession: targetSession,
            level,
            payment_method: paymentMethod,
            note,
            cleared_manually: true,
            cleared_at: now
          }
        }, { onConflict: 'reference' })
        .select()
        .single();

      if (payErr) {
        console.error('[Manual Dues Clearance Payment Error]:', payErr);
        return { error: `Failed to record payment: ${payErr.message}` };
      }

      // 2. Also record in departmental_dues table
      try {
        const { data: existingDues } = await supabase
          .from('departmental_dues')
          .select('id')
          .eq('reference', payRef)
          .maybeSingle();

        if (existingDues) {
          await supabase
            .from('departmental_dues')
            .update({
              registration_number: regNo,
              session: targetSession,
              amount: numAmount,
              status: 'paid',
              paid_at: now
            })
            .eq('id', existingDues.id);
        } else {
          await supabase
            .from('departmental_dues')
            .insert({
              registration_number: regNo,
              session: targetSession,
              amount: numAmount,
              status: 'paid',
              reference: payRef,
              paid_at: now,
              created_at: now
            });
        }
      } catch (_) {}

      return { success: true, payment: paymentRecord, reference: payRef };
    }
  } catch (err) {
    console.error('[Manual Dues Clearance Error]:', err);
    return { error: err.message || 'Failed to clear dues' };
  }

  return { success: true, reference: payRef };
}


/**
 * Revoke or cancel a student's departmental dues clearance
 */
export async function adminRevokeDuesClearance({ reference, registrationNumber, studentId }) {
  const now = new Date().toISOString();
  try {
    if (supabase) {
      if (reference) {
        await supabase
          .from('payments')
          .update({
            status: 'cancelled',
            updated_at: now
          })
          .eq('reference', reference);
      } else if (registrationNumber) {
        await supabase
          .from('payments')
          .update({
            status: 'cancelled',
            updated_at: now
          })
          .eq('registration_number', registrationNumber)
          .eq('payment_type', 'DEPARTMENTAL_DUES');
      }

      return { success: true };
    }
  } catch (err) {
    console.error('[Revoke Dues Clearance Error]:', err);
    return { error: err.message || 'Failed to revoke dues clearance' };
  }
  return { success: true };
}

/**
 * Administrative: Fetch payment email notification delivery logs
 */
export async function fetchPaymentNotificationLogs({
  status = 'ALL',
  paymentType = 'ALL',
  search = '',
  limit = 50,
  offset = 0
} = {}) {
  try {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.set('status', status);
    if (paymentType && paymentType !== 'ALL') params.set('paymentType', paymentType);
    if (search) params.set('search', search);
    params.set('limit', String(limit));
    params.set('offset', String(offset));

    let adminToken = '';
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('nacos_portal_admin_session') || localStorage.getItem('nacos_admin_token');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          adminToken = parsed.token || stored;
        } catch (_) {
          adminToken = stored;
        }
      }
    }

    const headers = { 'Content-Type': 'application/json' };
    if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;

    const res = await fetch(`/api/admin/payment-notifications?${params.toString()}`, { headers });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn('[Fetch Notification Logs API Warning]:', err.message);
  }

  // Fallback direct check against Supabase
  if (supabase) {
    try {
      let query = supabase.from('payment_notifications').select('id, notification_type, payment_id, payment_reference, registration_number, student_name, recipient_email, recipient_phone, email_status, sms_status, status, failure_reason, retry_count, sent_at, created_at, updated_at', { count: 'exact' });
      if (status && status !== 'ALL') query = query.eq('status', status.toLowerCase());
      if (paymentType && paymentType !== 'ALL') query = query.eq('payment_type', paymentType.toUpperCase());
      if (search) {
        query = query.or(`payment_reference.ilike.%${search}%,registration_number.ilike.%${search}%,student_name.ilike.%${search}%,recipient_email.ilike.%${search}%`);
      }
      const { data, count } = await query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);

      const { data: allNotifs } = await supabase.from('payment_notifications').select('status');
      const stats = { total: 0, sent: 0, failed: 0, queued: 0 };
      if (Array.isArray(allNotifs)) {
        stats.total = allNotifs.length;
        allNotifs.forEach(n => {
          if (n.status === 'sent') stats.sent++;
          else if (n.status === 'failed') stats.failed++;
          else stats.queued++;
        });
      }

      return {
        notifications: data || [],
        totalCount: count || 0,
        stats
      };
    } catch (_) {}
  }

  return { notifications: [], totalCount: 0, stats: { total: 0, sent: 0, failed: 0, queued: 0 } };
}

/**
 * Administrative: Retry a failed payment email notification
 */
export async function retryPaymentNotificationApi({ notificationId }) {
  if (!notificationId) return { success: false, error: 'Notification ID required' };

  try {
    let adminToken = '';
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('nacos_portal_admin_session') || localStorage.getItem('nacos_admin_token');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          adminToken = parsed.token || stored;
        } catch (_) {
          adminToken = stored;
        }
      }
    }

    const headers = { 'Content-Type': 'application/json' };
    if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;

    const res = await fetch('/api/admin/payment-notifications/retry', {
      method: 'POST',
      headers,
      body: JSON.stringify({ notificationId })
    });

    if (res.ok) {
      return await res.json();
    }
    const errData = await res.json().catch(() => ({}));
    return { success: false, error: errData.error || `HTTP ${res.status}` };
  } catch (err) {
    return { success: false, error: err.message };
  }
}




