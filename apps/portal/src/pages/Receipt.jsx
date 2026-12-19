import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Printer,
  ArrowLeft,
  CheckCircle,
  Loader,
  FileText,
  CreditCard,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import PortalLayout from '../components/PortalLayout';
import { printReceiptSlip } from '../utils/printReceipt';
import logoLight from '../assets/full-logo-light.png';
import { supabase, getDepartmentalDuesFee, getIdCardSettings } from '@nacos/supabase';
import { getActiveAcademicSession, calculateAcademicProgression } from '@nacos/config/academic';

/**
 * Official In-Portal Payment & Clearance Receipt Page
 * 
 * Loads directly into the student portal dashboard instead of popping up as an intrusive modal.
 * Matches authentic A4/A5 POS Thermal Receipt formatting:
 * - Centered NACOS FUTO brand logo at top (no text above it)
 * - Monospace POS receipt styling with itemized breakdown
 * - Guaranteed non-blank printing via isolated iframe printing engine
 */
const Receipt = () => {
  const location = useLocation();
  const _navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const referenceParam = searchParams.get('reference') || searchParams.get('ref') || '';
  const typeParam = searchParams.get('type') || '';
  const isInvoiceParam = searchParams.get('invoice') === 'true';

  const [receiptData, setReceiptData] = useState(() => {
    if (location.state?.receiptData) {
      return location.state.receiptData;
    }
    return null;
  });
  const [loading, setLoading] = useState(!location.state?.receiptData);
  const [error, setError] = useState('');

  useEffect(() => {
    // If state was passed on navigation, we already have complete receipt data
    if (location.state?.receiptData) {
      setReceiptData(location.state.receiptData);
      setLoading(false);
      return;
    }

    // Otherwise, dynamically fetch / reconstruct receipt from authoritative sources
    const loadReceipt = async () => {
      setLoading(true);
      setError('');

      const storedUser = localStorage.getItem('nacos_user');
      let currentUser = null;
      if (storedUser) {
        try {
          currentUser = JSON.parse(storedUser);
        } catch { /* ignore */ }
      }

      const cleanMatric = (currentUser?.matric || currentUser?.registration_number || '').trim().toUpperCase();
      const isIdCardType = typeParam.toLowerCase().includes('id') || referenceParam.toUpperCase().includes('IDCARD');
      const isDuesType = !isIdCardType;

      try {
        let dbPayment = null;

        // 1. Try finding payment record in Supabase
        if (supabase && (referenceParam || cleanMatric)) {
          let query = supabase.from('payments').select('id, student_id, registration_number, payment_type, provider, amount, currency, status, reference, provider_payment_id, paid_at, created_at, metadata');
          if (referenceParam) {
            const isRefUuid = /^[0-9a-fA-F-]{36}$/.test(referenceParam);
            const orList = [`reference.eq.${referenceParam}`, `provider_payment_id.eq.${referenceParam}`];
            if (isRefUuid) orList.push(`id.eq.${referenceParam}`);
            query = query.or(orList.join(','));
          } else if (cleanMatric) {
            query = query.eq('registration_number', cleanMatric);
            if (isIdCardType) query = query.eq('payment_type', 'ID_CARD');
          }
          const { data: pRows } = await query.order('created_at', { ascending: false }).limit(1);
          if (pRows && pRows.length > 0) {
            dbPayment = pRows[0];
          }
        }

        // 2. Fallback to departmental_dues table if Dues type
        if (!dbPayment && supabase && cleanMatric && isDuesType) {
          const { data: dRow } = await supabase
            .from('departmental_dues')
            .select('id, registration_number, session, amount, status, reference, paid_at, created_at')
            .eq('registration_number', cleanMatric)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (dRow) {
            let duesFee = Number(dRow.amount);
            if (!duesFee || isNaN(duesFee)) {
              const liveDuesSettings = await getDepartmentalDuesFee(dRow.session);
              duesFee = Number(liveDuesSettings?.dues_amount) || 0;
            }
            dbPayment = {
              reference: dRow.reference || dRow.payment_reference,
              amount: duesFee,
              payment_type: 'Departmental Dues',
              provider: 'Online Gateway',
              created_at: dRow.created_at || dRow.paid_at,
              status: dRow.status || 'verified'
            };
          }
        }

        // 3. Fallback to id_card_applications if ID card type
        if (!dbPayment && supabase && cleanMatric && isIdCardType) {
          const { data: appRow } = await supabase
            .from('id_card_applications')
            .select('amount, payment_reference, created_at, payment_status')
            .or(`registration_number.eq.${cleanMatric},matric_number.eq.${cleanMatric}`)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (appRow) {
            let idFee = Number(appRow.amount);
            if (!idFee || isNaN(idFee)) {
              const liveIdSettings = await getIdCardSettings();
              idFee = Number(liveIdSettings?.id_card_fee) || 0;
            }
            dbPayment = {
              reference: appRow.payment_reference || `NACOS/IDCARD/${cleanMatric}`,
              amount: idFee,
              payment_type: 'Student ID Card Issuance',
              provider: 'Online Gateway',
              created_at: appRow.created_at,
              status: appRow.payment_status || 'verified'
            };
          }
        }

        let amt = Number(dbPayment?.amount);
        if (!amt || isNaN(amt)) {
          if (isIdCardType) {
            const liveIdSettings = await getIdCardSettings();
            amt = Number(liveIdSettings?.id_card_fee) || 0;
          } else {
            const liveDuesSettings = await getDepartmentalDuesFee();
            amt = Number(liveDuesSettings?.dues_amount) || 0;
          }
        }

        const dDate = dbPayment?.paid_at || dbPayment?.created_at ? new Date(dbPayment.paid_at || dbPayment.created_at) : new Date();

        const dbStatus = String(dbPayment?.status || '').toLowerCase();
        const isRecordConfirmedPaid = Boolean(dbPayment && ['successful', 'paid', 'verified', 'approved'].includes(dbStatus));
        const derivedIsInvoice = isInvoiceParam || !isRecordConfirmedPaid;

        const reconstructed = {
          receiptNo: dbPayment?.reference || referenceParam || `NACOS/${isIdCardType ? 'IDCARD' : 'DUES'}/${cleanMatric || 'REC'}`,
          transactionId: dbPayment?.provider_payment_id || dbPayment?.id || dbPayment?.reference || 'UNVERIFIED',
          date: !isNaN(dDate.getTime()) ? dDate.toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
          time: !isNaN(dDate.getTime()) ? dDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : new Date().toLocaleTimeString('en-GB'),
          studentName: currentUser?.full_name || currentUser?.name || 'Student Member',
          matricNo: cleanMatric || '',
          department: currentUser?.department || 'Computer Science',
          level: dbPayment?.level || dbPayment?.metadata?.level || (currentUser ? calculateAcademicProgression(currentUser).levelString : ''),
          session: dbPayment?.academic_session || dbPayment?.metadata?.academic_session || dbPayment?.session || currentUser?.academic_session || getActiveAcademicSession(),
          amount: amt,
          rawAmount: amt,
          paymentType: isIdCardType ? 'Student ID Card Issuance' : 'Departmental Dues Clearance',
          paymentMethod: isRecordConfirmedPaid
            ? (dbPayment?.provider ? `${String(dbPayment.provider).replace(/bachs/gi, 'Online Gateway')} (Confirmed)` : 'Online Gateway (Confirmed)')
            : 'Pending Verification',
          status: derivedIsInvoice ? 'PENDING' : 'APPROVED',
          isInvoice: derivedIsInvoice,
          isPaid: !derivedIsInvoice
        };

        setReceiptData(reconstructed);
      } catch (err) {
        console.warn('Receipt record error:', err);
        setError('Could not load specific receipt record. Displaying session clearance slip.');
      } finally {
        setLoading(false);
      }
    };

    loadReceipt();
  }, [location.state, referenceParam, typeParam, isInvoiceParam]);

  const handlePrint = () => {
    printReceiptSlip('official-pos-receipt-slip');
  };

  const isIdCard = receiptData?.paymentType?.toLowerCase().includes('id') || typeParam.toLowerCase().includes('id');
  const backRoute = isIdCard ? '/id-card' : '/dues';
  const backLabel = isIdCard ? 'Back to Student ID Card' : 'Back to Departmental Dues';

  const numAmount = typeof receiptData?.rawAmount === 'number' 
    ? receiptData.rawAmount 
    : (parseFloat(String(receiptData?.amount || 0).replace(/[^0-9.]/g, '')) || 0);
  const formattedAmount = numAmount.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (loading) {
    return (
      <PortalLayout>
        <div className="flex flex-col items-center justify-center min-h-[460px] space-y-3">
          <Loader className="w-8 h-8 text-[#138601] animate-spin" />
          <div className="text-center space-y-1">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">
              Loading Official Electronic Receipt
            </p>
            <p className="text-xs text-gray-500 dark:text-green-200/70">
              Verifying institutional payment &amp; clearance standing...
            </p>
          </div>
        </div>
      </PortalLayout>
    );
  }

  if (!receiptData) {
    return (
      <PortalLayout>
        <div className="max-w-md mx-auto my-12 p-6 bg-white dark:bg-[#083002] rounded-xl border border-gray-200 dark:border-[#138601]/30 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-base font-bold text-gray-900 dark:text-white">Receipt Record Not Found</h2>
          <p className="text-xs text-gray-500 dark:text-green-200/70">
            We could not locate this transaction receipt. Please return to your payments history.
          </p>
          <Link
            to={backRoute}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold text-white bg-[#0e8040] hover:bg-[#0b6a34]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel}</span>
          </Link>
        </div>
      </PortalLayout>
    );
  }

  return (
    <PortalLayout>
      <div className="space-y-6 max-w-4xl mx-auto pb-12">
        
        {/* Navigation & Actions Top Bar (Hidden on Print) */}
        <div className="flex flex-row items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <Link
              to={backRoute}
              aria-label="Back"
              className="p-2 -ml-2 rounded-lg text-gray-700 hover:text-black hover:bg-gray-100 dark:text-green-100 dark:hover:text-white dark:hover:bg-white/10 transition-colors"
            >
              <ArrowLeft className="w-6 h-6 stroke-[2.5]" />
            </Link>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
              Official Payment Receipt
            </h1>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-xs sm:text-sm font-bold text-white bg-[#0e8040] hover:bg-[#0b6a34] transition-all cursor-pointer shadow-sm active:scale-95"
              id="page-receipt-print-btn"
            >
              <Printer className="w-4 h-4" />
              <span>Print Receipt</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 print:hidden">
            {error}
          </div>
        )}

        {/* ========================================================= */}
        {/* CENTERED A4/A5 PROPORTION POS THERMAL RECEIPT SLIP        */}
        {/* ========================================================= */}
        <div className="flex justify-center w-full print:m-0 print:p-0">
          <div
            id="official-pos-receipt-slip"
            className="w-full max-w-[420px] sm:max-w-[450px] bg-white text-gray-950 font-mono text-[11px] sm:text-xs rounded-xl shadow-xl p-5 sm:p-7 border border-gray-300 dark:border-gray-200 print:border print:border-dashed print:border-gray-400 print:shadow-none print:p-4 print:rounded-none"
            style={{
              fontFamily: "'Courier New', Courier, monospace, 'SFMono-Regular', Consolas"
            }}
          >
            {/* Top Logo Centered (NO text at top as requested) */}
            <div className="flex justify-center items-center py-2 mb-3">
              <img
                src={logoLight}
                alt="NACOS FUTO"
                className="h-10 sm:h-12 w-auto object-contain"
              />
            </div>

            {/* Slip Type Badge */}
            <div className="my-2 py-1.5 border-y border-dashed border-gray-400 text-center font-bold uppercase tracking-wider text-xs">
              {receiptData.isInvoice ? '*** PROFORMA INVOICE SLIP ***' : '*** OFFICIAL PAYMENT RECEIPT ***'}
            </div>

            {/* Receipt & Transaction Particulars */}
            <div className="space-y-1 py-1.5 text-[11px] sm:text-xs">
              <div className="flex justify-between">
                <span className="text-gray-600">RECEIPT NO:</span>
                <span className="font-bold">{receiptData.receiptNo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">TRANS REF:</span>
                <span className="font-bold truncate max-w-[220px]">{receiptData.transactionId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">DATE:</span>
                <span>{receiptData.date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">TIME:</span>
                <span>{receiptData.time}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">STATUS:</span>
                <span className={`font-black ${receiptData.isPaid ? 'text-black' : 'text-gray-700'}`}>
                  {receiptData.isPaid ? 'APPROVED / CLEARED' : 'PENDING'}
                </span>
              </div>
            </div>

            {/* Dashed Divider */}
            <div className="my-2 border-t border-dashed border-gray-400"></div>

            {/* Student Particulars */}
            <div className="space-y-1 py-1.5 text-[11px] sm:text-xs">
              <div className="flex justify-between">
                <span className="text-gray-600">NAME:</span>
                <span className="font-bold uppercase text-right truncate max-w-[240px]">{receiptData.studentName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">REG / MATRIC:</span>
                <span className="font-bold">{receiptData.matricNo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">DEPARTMENT:</span>
                <span>{receiptData.department}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">LEVEL:</span>
                <span className="font-bold">{receiptData.level}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">SESSION:</span>
                <span>{receiptData.session}</span>
              </div>
            </div>

            {/* Double Dashed Divider */}
            <div className="my-2 border-t-2 border-dashed border-gray-400"></div>

            {/* Itemized Breakdown Table */}
            <div className="space-y-1.5 py-1.5 text-[11px] sm:text-xs">
              <div className="flex justify-between font-bold border-b border-dashed border-gray-300 pb-1">
                <span>DESCRIPTION</span>
                <span>QTY</span>
                <span>AMOUNT</span>
              </div>

              <div className="flex justify-between pt-1">
                <span className="font-bold truncate max-w-[220px]">
                  {receiptData.paymentType || `Departmental Dues (${receiptData.level})`}
                </span>
                <span>1</span>
                <span className="font-bold">₦{formattedAmount}</span>
              </div>

              <div className="flex justify-between text-[10px] sm:text-[11px] text-gray-600">
                <span>E-Portal Clearance Levy</span>
                <span>1</span>
                <span>₦0.00</span>
              </div>
              <div className="flex justify-between text-[10px] sm:text-[11px] text-gray-600">
                <span>Secretariat Tech Levy</span>
                <span>1</span>
                <span>₦0.00</span>
              </div>
            </div>

            {/* Total Box */}
            <div className="my-2.5 border-y-2 border-black py-2">
              <div className="flex justify-between text-sm sm:text-base font-black">
                <span>TOTAL PAID:</span>
                <span>₦{formattedAmount}</span>
              </div>
            </div>

            {/* Payment Method & Issuer */}
            <div className="space-y-1 text-[10px] sm:text-[11px] text-gray-700 py-1">
              <div className="flex justify-between">
                <span>PAYMENT METHOD:</span>
                <span className="font-bold uppercase">{receiptData.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span>ISSUED BY:</span>
                <span>DIRECTOR OF FINANCE</span>
              </div>
            </div>

            {/* Footer Notice */}
            <div className="mt-3 pt-2.5 border-t border-dashed border-gray-400 text-center text-[10px] sm:text-[11px] text-gray-600 leading-tight">
              *** OFFICIAL NACOS RECEIPT &bull; RETAIN FOR CLEARANCE ***
              <br />
              THANK YOU FOR SUPPORTING YOUR DEPARTMENT
            </div>
          </div>
        </div>

      </div>
    </PortalLayout>
  );
};

export default Receipt;
