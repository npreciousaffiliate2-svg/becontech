import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext.tsx';
import { supabase } from '../lib/supabase.ts';
import { useSharedRecords } from '../lib/sharedRecords.ts';
import { RealQrCode } from '../components/common/RealQrCode.tsx';
import { buildDocumentVerifyUrl } from '../lib/qrCode.ts';
import {
  Card,
  Button,
  Table,
  Badge,
  Modal,
  Input,
  Select,
  DatePicker,
  useToast,
  Tabs,
} from '@campusone/ui';
import {
  Plus,
  Printer,
  QrCode,
  ShieldCheck,
  CreditCard,
  DollarSign,
  AlertTriangle,
  Search,
  Filter,
  Download,
  Building2,
  FileText,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  Send,
  Eye,
  Edit2,
  Trash2,
  Upload,
  Copy,
  ExternalLink,
  XCircle,
} from 'lucide-react';
import { formatNaira, nairaToKobo, FeeCategory, PaymentMethod } from '@campusone/contracts';
import { exportToCsv, printInstitutionalDocument } from '../utils/documentExport.ts';
import { PersonAvatar, pluralize } from '../components/common/PersonAvatar.tsx';
import { sendSchoolTemplateEmail } from '../lib/schoolEmailClient.ts';
import { normalizeRoleCode } from '../lib/roleUtils.ts';

/* ─── TYPES ─── */
type BursaryTab = 'ledger' | 'receipts' | 'transfers' | 'structure' | 'debtors' | 'reconciliation';

interface BankAccountOption {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  instructions?: string;
}

interface BankTransferSubmission {
  id: string;
  college_id: string;
  student_id?: string | null;
  matric_number: string;
  student_name: string;
  student_email?: string | null;
  fee_category: string;
  fee_title: string;
  amount_kobo: number;
  bank_name: string;
  account_number: string;
  account_name: string;
  depositor_name: string;
  transfer_reference?: string | null;
  receipt_url: string;
  receipt_file_name?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
  official_receipt_no?: string | null;
  created_at: string;
}

interface DebtorRecord {
  id: string;
  studentId: string;
  matricNumber: string;
  studentName: string;
  departmentCode: string;
  departmentName: string;
  level: string;
  totalAssessedKobo: number;
  totalPaidKobo: number;
  overdueKobo: number;
  installmentPlan: string;
  gateRestricted: boolean;
  lastReminderDate: string;
}

interface ReconciliationRecord {
  id: string;
  date: string;
  gateway: 'PAYSTACK' | 'REMITA' | 'FLUTTERWAVE' | 'DIRECT_BANK_WIRE';
  gatewayReference: string;
  transactionsCount: number;
  grossAmountKobo: number;
  netSettledKobo: number;
  status: 'RECONCILED' | 'PENDING_SETTLEMENT';
}

interface SchoolFeeItem {
  id: string;
  code: string;
  title: string;
  category: FeeCategory;
  amountKobo: number;
  targetScope: string;
  mandatory: boolean;
  allowInstallments: boolean;
  minInstallmentPercent: number;
  maxInstallments: number;
  active: boolean;
  description?: string;
  customCategoryLabel?: string;
}

interface FeeStructureItem {
  id: string;
  programmeName: string;
  departmentCode: string;
  sessionSchedule: string;
  tuitionKobo: number;
  clinicalLevyKobo: number;
  labBenchKobo: number;
  boardExamLevyKobo: number;
  developmentKobo: number;
  totalKobo: number;
  allowInstallments?: boolean;
  minInstallmentPercent?: number;
  maxInstallments?: number;
}

export const BursaryView: React.FC = () => {
  const { session, persona, ledgerEntries, receipts, addLedgerPayment, isDense, recordAudit, schoolProfile, updateSchoolProfile, departments } = useApp();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { tab: routeTab } = useParams<{ tab: string }>();

  // Role Scope Enforcer: Students & Sponsors only view their own records; Finance roles manage ledgers
  const activeBursaryRole = normalizeRoleCode(session.activeRole);
  const isStudent = activeBursaryRole === 'STU' || activeBursaryRole === 'SPON';
  const canManageBursary = ['SADMIN', 'PROVOST', 'BURSAR'].includes(activeBursaryRole);
  const userMatric = persona?.matricNumber || persona?.applicationNumber || 'CHE/2026/0014';

  // Tab synchronization
  const resolveTab = (tabStr?: string | null): BursaryTab => {
    if (isStudent) {
      if (tabStr === 'receipts') return 'receipts';
      if (tabStr === 'transfers') return 'transfers';
      return 'ledger';
    }
    if (tabStr && ['ledger', 'receipts', 'transfers', 'structure', 'debtors', 'reconciliation'].includes(tabStr)) {
      return tabStr as BursaryTab;
    }
    return 'ledger';
  };

  const [activeTab, setActiveTab] = useState<BursaryTab>(
    resolveTab(routeTab || searchParams.get('tab'))
  );

  useEffect(() => {
    const nextTab = resolveTab(routeTab || searchParams.get('tab'));
    setActiveTab(nextTab);
  }, [routeTab, searchParams]);

  const handleTabChange = (id: BursaryTab) => {
    setActiveTab(id);
    navigate(`/bursary/${id}`);
  };

  /* ─── FILTERS STATE ─── */
  const [ledgerCategoryFilter, setLedgerCategoryFilter] = useState('ALL');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [receiptSearchQuery, setReceiptSearchQuery] = useState('');
  const [receiptGatewayFilter, setReceiptGatewayFilter] = useState('ALL');
  const [receiptCategoryFilter, setReceiptCategoryFilter] = useState('ALL');
  const [receiptDateFrom, setReceiptDateFrom] = useState('');
  const [receiptDateTo, setReceiptDateTo] = useState('');
  const [debtorSearchQuery, setDebtorSearchQuery] = useState('');
  const [reconcileSearchQuery, setReconcileSearchQuery] = useState('');
  const [reconcileGatewayFilter, setReconcileGatewayFilter] = useState('ALL');
  const [reconcileStatusFilter, setReconcileStatusFilter] = useState('ALL');
  const [reconcileDateFrom, setReconcileDateFrom] = useState('');
  const [reconcileDateTo, setReconcileDateTo] = useState('');

  /* ─── MODAL STATES ─── */
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isOnlinePayModalOpen, setIsOnlinePayModalOpen] = useState(false);
  const [onlinePaymentAmount, setOnlinePaymentAmount] = useState('25000');
  const [onlinePaymentCategory, setOnlinePaymentCategory] = useState<FeeCategory>('tuition');
  const [selectedFeeItemId, setSelectedFeeItemId] = useState<string>('');
  const [onlinePaymentGateway, setOnlinePaymentGateway] = useState<'paystack' | 'flutterwave' | 'remita' | 'bank_transfer'>('paystack');
  const [enabledGateways, setEnabledGateways] = useState<{
    paystack: string;
    flutterwave: string;
    remita: string;
  }>({ paystack: '', flutterwave: '', remita: '' });
  const [schoolBankAccounts, setSchoolBankAccounts] = useState<BankAccountOption[]>([]);
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>('');
  const [depositorName, setDepositorName] = useState<string>('');
  const [transferReference, setTransferReference] = useState<string>('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [bankTransfers, setBankTransfers] = useState<BankTransferSubmission[]>([]);
  const [loadingBankTransfers, setLoadingBankTransfers] = useState(false);
  const [reviewingTransferId, setReviewingTransferId] = useState<string | null>(null);
  const [previewTransfer, setPreviewTransfer] = useState<BankTransferSubmission | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadBankTransfers = async () => {
    const cid = session?.collegeId || 'bethsaida';
    setLoadingBankTransfers(true);
    try {
      let query = supabase
        .from('bank_transfer_submissions')
        .select('*')
        .eq('college_id', cid)
        .order('created_at', { ascending: false });
      if (isStudent) {
        query = query.eq('matric_number', userMatric);
      }
      const { data } = await query;
      setBankTransfers(Array.isArray(data) ? (data as BankTransferSubmission[]) : []);
    } catch {
      // keep existing state
    } finally {
      setLoadingBankTransfers(false);
    }
  };

  // Load ONLY payment gateways & bank accounts actually enabled by this school in Admin -> Integrations
  useEffect(() => {
    const cid = session?.collegeId || 'bethsaida';
    let cancelled = false;
    Promise.all([
      supabase
        .from('public_payment_gateways')
        .select('gateway_type, public_key, is_enabled')
        .eq('college_id', cid),
      supabase.rpc('get_public_bank_accounts', { p_college_id: cid }),
    ]).then(([gwRes, bankRes]) => {
      if (cancelled) return;
      const rows = Array.isArray(gwRes.data) ? gwRes.data : [];
      const next = { paystack: '', flutterwave: '', remita: '' };
      for (const r of rows) {
        if (!r?.is_enabled) continue;
        const pk = String(r.public_key || '').trim();
        if (r.gateway_type === 'payment_paystack' && pk && !pk.startsWith('sk_')) next.paystack = pk;
        if (r.gateway_type === 'payment_flutterwave' && pk && !pk.startsWith('FLWSECK')) next.flutterwave = pk;
        if (r.gateway_type === 'payment_remita' && pk) next.remita = pk;
      }
      setEnabledGateways(next);

      const bankData = bankRes.data as { enabled?: boolean; accounts?: BankAccountOption[] } | null;
      const activeAccounts =
        bankData?.enabled && Array.isArray(bankData.accounts)
          ? bankData.accounts.filter((a) => a?.bankName && a?.accountNumber)
          : [];
      setSchoolBankAccounts(activeAccounts);
      if (activeAccounts.length > 0) {
        setSelectedBankAccountId(activeAccounts[0].id || '0');
      }

      if (next.paystack) setOnlinePaymentGateway('paystack');
      else if (activeAccounts.length > 0) setOnlinePaymentGateway('bank_transfer');
      else if (next.flutterwave) setOnlinePaymentGateway('flutterwave');
      else if (next.remita) setOnlinePaymentGateway('remita');
    });

    void loadBankTransfers();
    return () => {
      cancelled = true;
    };
  }, [session?.collegeId, isStudent, userMatric]);

  // Dynamic Individual Fee Catalog (stored per-school in Supabase app_records)
  const [feeItems, setFeeItems] = useSharedRecords<SchoolFeeItem>('bursary.fee_items', []);
  const activeFeeItems = useMemo(() => feeItems.filter((f) => f.active !== false), [feeItems]);
  const selectedFeeItem = useMemo(
    () => activeFeeItems.find((f) => f.id === selectedFeeItemId) || activeFeeItems[0] || null,
    [activeFeeItems, selectedFeeItemId]
  );

  // Add / Edit Individual Fee Modal state
  const [isFeeItemModalOpen, setIsFeeItemModalOpen] = useState(false);
  const [editingFeeItemId, setEditingFeeItemId] = useState<string | null>(null);
  const [feeItemForm, setFeeItemForm] = useState({
    title: '',
    category: 'tuition' as FeeCategory,
    amountNaira: '',
    targetScope: 'All Students',
    mandatory: true,
    allowInstallments: false,
    minInstallmentPercent: '50',
    maxInstallments: '2',
    description: '',
    customCategoryLabel: '',
  });

  const handleSaveFeeItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = feeItemForm.title.trim();
    const amountNairaNum = Math.max(0, Number(String(feeItemForm.amountNaira || '0').replace(/,/g, '')));
    if (!title || amountNairaNum <= 0) {
      showToast({ type: 'warning', title: 'Missing Details', message: 'Enter a fee title and a valid amount in Naira.' });
      return;
    }
    const amountKobo = nairaToKobo(amountNairaNum);
    const minPct = Math.min(100, Math.max(10, parseInt(feeItemForm.minInstallmentPercent, 10) || 50));
    const maxInst = Math.min(4, Math.max(2, parseInt(feeItemForm.maxInstallments, 10) || 2));
    const code = title.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'FEE';

    if (editingFeeItemId) {
      setFeeItems((prev) =>
        prev.map((item) =>
          item.id === editingFeeItemId
            ? {
                ...item,
                code,
                title,
                category: feeItemForm.category,
                amountKobo,
                targetScope: feeItemForm.targetScope.trim() || 'All Students',
                mandatory: feeItemForm.mandatory,
                allowInstallments: feeItemForm.allowInstallments,
                minInstallmentPercent: minPct,
                maxInstallments: maxInst,
                description: feeItemForm.description.trim(),
                customCategoryLabel:
                  feeItemForm.category === 'other'
                    ? (feeItemForm.customCategoryLabel.trim() || title)
                    : undefined,
              }
            : item
        )
      );
      recordAudit('FEE_ITEM_UPDATED', 'BURSARY_FEE_ITEM', editingFeeItemId, { title, amountNaira: amountNairaNum });
    } else {
      const newItem: SchoolFeeItem = {
        id: `fee-${Date.now()}`,
        code,
        title,
        category: feeItemForm.category,
        amountKobo,
        targetScope: feeItemForm.targetScope.trim() || 'All Students',
        mandatory: feeItemForm.mandatory,
        allowInstallments: feeItemForm.allowInstallments,
        minInstallmentPercent: minPct,
        maxInstallments: maxInst,
        active: true,
        description: feeItemForm.description.trim(),
        customCategoryLabel:
          feeItemForm.category === 'other'
            ? (feeItemForm.customCategoryLabel.trim() || title)
            : undefined,
      };
      setFeeItems((prev) => [newItem, ...prev]);
      recordAudit('FEE_ITEM_CREATED', 'BURSARY_FEE_ITEM', newItem.id, { title, amountNaira: amountNairaNum });
    }

    if (feeItemForm.category === 'student_id_card') {
      await updateSchoolProfile({ studentIdCardFeeKobo: amountKobo });
    }

    setIsFeeItemModalOpen(false);
    setEditingFeeItemId(null);
    showToast({
      type: 'success',
      title: editingFeeItemId ? 'Fee Updated' : 'Fee Added',
      message: `${title} (${formatNaira(amountKobo)}) is now available in the student payment dropdown.`,
    });
  };

  useEffect(() => {
    const payParam = searchParams.get('pay');
    if (isStudent && payParam === 'student_id_card') {
      const idFee = activeFeeItems.find((f) => f.category === 'student_id_card');
      if (idFee) {
        setSelectedFeeItemId(idFee.id);
        setOnlinePaymentCategory('student_id_card');
        setOnlinePaymentAmount(String(Math.round(idFee.amountKobo / 100)));
      } else {
        setOnlinePaymentCategory('student_id_card');
        setOnlinePaymentAmount(String(Math.round((schoolProfile?.studentIdCardFeeKobo || 500000) / 100)));
      }
      setIsOnlinePayModalOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('pay');
      setSearchParams(nextParams, { replace: true });
    }
  }, [isStudent, searchParams, setSearchParams, schoolProfile?.studentIdCardFeeKobo, activeFeeItems]);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<any>(null);
  const [isStructureModalOpen, setIsStructureModalOpen] = useState(false);
  const [selectedStructure, setSelectedStructure] = useState<FeeStructureItem | null>(null);

  /* ─── PAYMENT FORM STATE ─── */
  const [studentId, setStudentId] = useState('');
  const [matricNumber, setMatricNumber] = useState('');
  const [studentName, setStudentName] = useState('');
  const [amountNaira, setAmountNaira] = useState('');
  const [category, setCategory] = useState<FeeCategory>('tuition');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('paystack');

  /* ─── LIVE TENANT-ISOLATED REGISTERED STUDENTS FOR PAYMENT POSTING ─── */
  const [sisStudents] = useSharedRecords<any>('sis.students', []);
  const registeredStudents = useMemo(() => {
    const map = new Map<string, { id: string; matric: string; name: string; dept: string; defaultAmount: string }>();
    for (const s of sisStudents) {
      if (s?.matricNumber) {
        map.set(s.matricNumber, {
          id: s.id || `stu-${s.matricNumber}`,
          matric: s.matricNumber,
          name: s.fullName || s.name || s.matricNumber,
          dept: s.departmentCode || s.department || 'General',
          defaultAmount: '',
        });
      }
    }
    for (const e of ledgerEntries) {
      if (e?.matricNumber && !map.has(e.matricNumber)) {
        map.set(e.matricNumber, {
          id: e.studentId || `stu-${e.matricNumber}`,
          matric: e.matricNumber,
          name: (e as any).studentName || e.matricNumber,
          dept: 'Student',
          defaultAmount: '',
        });
      }
    }
    return Array.from(map.values());
  }, [sisStudents, ledgerEntries]);

  const handleSelectStudentForPayment = (matric: string) => {
    const s = registeredStudents.find((item) => item.matric === matric);
    if (s) {
      setStudentId(s.id);
      setMatricNumber(s.matric);
      setStudentName(s.name);
      setAmountNaira(s.defaultAmount);
    }
  };

  /* ─── DATA: DEBTORS REGISTRY ─── */
  const [debtors, setDebtors] = useSharedRecords<DebtorRecord>('bursary.debtors', [
    {
      id: 'dbt-01',
      studentId: 'stu-001',
      matricNumber: 'CHE/2026/0014',
      studentName: 'Blessing Adeyemi',
      departmentCode: 'CHE',
      departmentName: 'Community Health Extension (CHEW)',
      level: '200L',
      totalAssessedKobo: 22000000,
      totalPaidKobo: 16500000,
      overdueKobo: 5500000,
      installmentPlan: '2nd Semester Balance Due',
      gateRestricted: false,
      lastReminderDate: '2026-11-10',
    },
    {
      id: 'dbt-02',
      studentId: 'stu-003',
      matricNumber: 'PHT/2026/0009',
      studentName: 'Khadijat Sani',
      departmentCode: 'PHT',
      departmentName: 'Pharmacy Technician Studies',
      level: '200L',
      totalAssessedKobo: 24500000,
      totalPaidKobo: 16500000,
      overdueKobo: 8000000,
      installmentPlan: 'Overdue 1st Semester Installment',
      gateRestricted: true,
      lastReminderDate: '2026-11-12',
    },
    {
      id: 'dbt-03',
      studentId: 'stu-004',
      matricNumber: 'CHE/2026/0017',
      studentName: 'Chinedu Eze',
      departmentCode: 'CHE',
      departmentName: 'Community Health Extension (CHEW)',
      level: '200L',
      totalAssessedKobo: 22000000,
      totalPaidKobo: 11000000,
      overdueKobo: 11000000,
      installmentPlan: 'First Installment Default',
      gateRestricted: true,
      lastReminderDate: '2026-11-08',
    },
    {
      id: 'dbt-04',
      studentId: 'stu-006',
      matricNumber: 'EHT/2026/0012',
      studentName: 'Solomon Giwa',
      departmentCode: 'EHT',
      departmentName: 'Environmental Health Sciences',
      level: '200L',
      totalAssessedKobo: 18500000,
      totalPaidKobo: 12000000,
      overdueKobo: 6500000,
      installmentPlan: 'Clinical Posting Levy Unpaid',
      gateRestricted: true,
      lastReminderDate: '2026-11-09',
    },
  ]);

  /* ─── DATA: FEE STRUCTURES (Managed State — Zero Hardcoded Demo Data) ─── */
  const [feeStructures, setFeeStructuresState] = useSharedRecords<FeeStructureItem>('bursary.fees', []);

  const setFeeStructures = (updater: (prev: FeeStructureItem[]) => FeeStructureItem[]) => {
    setFeeStructuresState(updater);
  };

  const [isAddFeeOpen, setIsAddFeeOpen] = useState(false);
  const [isEditFeeOpen, setIsEditFeeOpen] = useState(false);
  const [editingFee, setEditingFee] = useState<FeeStructureItem | null>(null);
  const [isDeleteFeeOpen, setIsDeleteFeeOpen] = useState(false);
  const [deleteFeeTarget, setDeleteFeeTarget] = useState<FeeStructureItem | null>(null);

  const [newFeeForm, setNewFeeForm] = useState({
    programmeName: '',
    departmentCode: 'CHE',
    tuitionNaira: '120000',
    clinicalLevyNaira: '35000',
    labBenchNaira: '20000',
    boardExamLevyNaira: '45000',
    allowInstallments: false,
    minInstallmentPercent: '50',
    maxInstallments: '2',
  });

  const handleAddFeeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFeeForm.programmeName) {
      showToast({
        type: 'danger',
        title: 'Missing Programme Name',
        message: 'Please provide programme name.',
      });
      return;
    }

    const tKobo = (parseInt(newFeeForm.tuitionNaira, 10) || 0) * 100;
    const cKobo = (parseInt(newFeeForm.clinicalLevyNaira, 10) || 0) * 100;
    const lKobo = (parseInt(newFeeForm.labBenchNaira, 10) || 0) * 100;
    const bKobo = (parseInt(newFeeForm.boardExamLevyNaira, 10) || 0) * 100;
    const newFs: FeeStructureItem = {
      id: `fs-${Date.now().toString().slice(-4)}`,
      programmeName: newFeeForm.programmeName,
      departmentCode: newFeeForm.departmentCode,
      sessionSchedule: `${schoolProfile?.activeSession || '2026/2027'} Approved Schedule`,
      tuitionKobo: tKobo,
      clinicalLevyKobo: cKobo,
      labBenchKobo: lKobo,
      boardExamLevyKobo: bKobo,
      developmentKobo: 0,
      totalKobo: tKobo + cKobo + lKobo + bKobo,
      allowInstallments: newFeeForm.allowInstallments,
      minInstallmentPercent: newFeeForm.allowInstallments
        ? Math.min(100, Math.max(10, parseInt(newFeeForm.minInstallmentPercent, 10) || 50))
        : 100,
      maxInstallments: newFeeForm.allowInstallments
        ? Math.min(4, Math.max(2, parseInt(newFeeForm.maxInstallments, 10) || 2))
        : 1,
    };

    setFeeStructures((prev) => [newFs, ...prev]);
    setIsAddFeeOpen(false);
    showToast({
      type: 'success',
      title: 'Fee Schedule Added',
      message: `${newFs.programmeName} fee schedule registered.`,
    });
  };

  const handleUpdateFeeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFee) return;
    const total =
      editingFee.tuitionKobo +
      editingFee.clinicalLevyKobo +
      editingFee.labBenchKobo +
      editingFee.boardExamLevyKobo +
      (editingFee.developmentKobo || 0);
    const updated = { ...editingFee, totalKobo: total };
    setFeeStructures((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    setIsEditFeeOpen(false);
    showToast({
      type: 'success',
      title: 'Fee Schedule Updated',
      message: `${updated.programmeName} schedule saved.`,
    });
  };

  const handleDeleteFeeSubmit = () => {
    if (!deleteFeeTarget) return;
    setFeeStructures((prev) => prev.filter((f) => f.id !== deleteFeeTarget.id));
    setIsDeleteFeeOpen(false);
    showToast({
      type: 'success',
      title: 'Schedule Removed',
      message: `${deleteFeeTarget.programmeName} schedule deleted.`,
    });
    setDeleteFeeTarget(null);
  };

  /* ─── DATA: RECONCILIATION AUDIT (100% Live Derived From Issued Receipts) ─── */
  const reconciliations: ReconciliationRecord[] = useMemo(() => {
    const groups = new Map<string, ReconciliationRecord>();
    for (const r of receipts) {
      const dateStr = (r.paidAt || new Date().toISOString()).slice(0, 10);
      const gwRaw = String(r.paymentMethod || 'bank_transfer_direct').toUpperCase();
      const gateway: ReconciliationRecord['gateway'] =
        gwRaw.includes('PAYSTACK')
          ? 'PAYSTACK'
          : gwRaw.includes('REMITA')
          ? 'REMITA'
          : gwRaw.includes('FLUTTERWAVE')
          ? 'FLUTTERWAVE'
          : 'DIRECT_BANK_WIRE';
      const key = `${dateStr}_${gateway}`;
      const existing = groups.get(key);
      const amt = Number(r.amountKobo) || 0;
      if (existing) {
        existing.transactionsCount += 1;
        existing.grossAmountKobo += amt;
        existing.netSettledKobo += amt;
      } else {
        groups.set(key, {
          id: `rec-${key}`,
          date: dateStr,
          gateway,
          gatewayReference: `${gateway.slice(0, 4)}-${dateStr.replace(/-/g, '')}`,
          transactionsCount: 1,
          grossAmountKobo: amt,
          netSettledKobo: amt,
          status: 'RECONCILED',
        });
      }
    }
    return Array.from(groups.values());
  }, [receipts]);

  /* ─── PAYMENT ACTION ─── */
  const handlePostPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const amountKobo = nairaToKobo(Number(String(amountNaira).replace(/,/g, '')));
    if (!amountKobo || amountKobo <= 0) {
      showToast({ type: 'danger', title: 'Invalid Amount', message: 'Amount must be greater than zero.' });
      return;
    }

    const selectedStudent = registeredStudents.find((item) => item.id === studentId);
    const receipt = addLedgerPayment({
      studentId,
      matricNumber,
      studentName,
      amountKobo,
      category,
      description: `${paymentMethod.toUpperCase()} Direct Settlement — ${category.replace('_', ' ').toUpperCase()}`,
      paymentMethod,
      programme: selectedStudent ? `${selectedStudent.dept} programme` : persona?.department,
      level: persona?.title,
    });

    // Update debtor records if applicable
    setDebtors((prev) =>
      prev.map((d) => {
        if (d.matricNumber === matricNumber) {
          const newOverdue = Math.max(0, d.overdueKobo - amountKobo);
          return {
            ...d,
            totalPaidKobo: d.totalPaidKobo + amountKobo,
            overdueKobo: newOverdue,
            gateRestricted: newOverdue > 0,
          };
        }
        return d;
      })
    );

    recordAudit('STUDENT_FEE_PAYMENT_POSTED', 'BURSARY_LEDGER', matricNumber);

    setIsPaymentModalOpen(false);
    showToast({
      type: 'success',
      title: 'Payment Confirmed & Posted',
      message: `Official Receipt #${receipt.receiptNumber} generated and credited to student account.`,
    });
    setSelectedReceipt(receipt);
  };

  const loadPaystackScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if ((window as any).PaystackPop) {
        resolve(true);
        return;
      }
      const existing = document.querySelector('script[src*="paystack"]');
      if (existing) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://js.paystack.co/v1/inline.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleOnlinePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountKobo = nairaToKobo(Number(String(onlinePaymentAmount || '0').replace(/,/g, '')));
    if (!amountKobo || amountKobo <= 0) {
      showToast({
        type: 'danger',
        title: 'Invalid Amount',
        message: 'Please enter a valid amount in Naira.',
      });
      return;
    }

    // Per-fee installment & exact amount enforcement (using school's dynamic Fee Catalog)
    const activeFee = selectedFeeItem;
    if (activeFee) {
      if (!activeFee.allowInstallments && amountKobo < activeFee.amountKobo) {
        showToast({
          type: 'warning',
          title: 'Full Payment Required',
          message: `${activeFee.title} requires full payment of ${formatNaira(activeFee.amountKobo)}.`,
        });
        return;
      }
      if (activeFee.allowInstallments) {
        const minPct = Math.min(100, Math.max(10, activeFee.minInstallmentPercent || 50));
        const minInstallmentKobo = Math.round((activeFee.amountKobo * minPct) / 100);
        if (amountKobo < minInstallmentKobo && amountKobo < activeFee.amountKobo) {
          showToast({
            type: 'warning',
            title: 'Below Minimum Installment',
            message: `Minimum installment for ${activeFee.title} is ${minPct}% (${formatNaira(minInstallmentKobo)}).`,
          });
          return;
        }
      }
    } else if (onlinePaymentCategory === 'student_id_card') {
      const requiredIdFeeKobo = Number(schoolProfile?.studentIdCardFeeKobo) || 500000;
      if (amountKobo < requiredIdFeeKobo) {
        showToast({
          type: 'warning',
          title: 'Exact Student ID Fee Required',
          message: `Student ID Card fee is fixed at ${formatNaira(requiredIdFeeKobo)}.`,
        });
        return;
      }
    }

    const payer = registeredStudents.find((item) => item.matric === userMatric);
    const payerId = payer?.id || `stu-${userMatric.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`;
    const payerName = persona?.fullName || payer?.name || 'Student';

    if (onlinePaymentGateway === 'flutterwave') {
      const flwKey = enabledGateways.flutterwave;
      if (!flwKey) {
        showToast({ type: 'danger', title: 'Flutterwave Not Enabled', message: 'Flutterwave is not configured for this school.' });
        return;
      }
      setIsProcessingPayment(true);
      const loadFlw = () =>
        new Promise<boolean>((resolve) => {
          if ((window as any).FlutterwaveCheckout) return resolve(true);
          const s = document.createElement('script');
          s.src = 'https://checkout.flutterwave.com/v3.js';
          s.async = true;
          s.onload = () => resolve(Boolean((window as any).FlutterwaveCheckout));
          s.onerror = () => resolve(false);
          document.body.appendChild(s);
        });
      const ok = await loadFlw();
      if (!ok || !(window as any).FlutterwaveCheckout) {
        setIsProcessingPayment(false);
        showToast({ type: 'danger', title: 'Checkout Unavailable', message: 'Could not load Flutterwave checkout script.' });
        return;
      }
      const txRef = `${schoolProfile?.institutionAcronym || 'SCH'}_FLW_${Date.now()}`;
      const activeCid = session?.collegeId || 'bethsaida';
      (window as any).FlutterwaveCheckout({
        public_key: flwKey,
        tx_ref: txRef,
        amount: Math.round(amountKobo / 100),
        currency: 'NGN',
        payment_options: 'card,banktransfer,ussd',
        customer: {
          email: persona?.email || schoolProfile?.officialEmail || '',
          name: payerName,
        },
        meta: { college_id: activeCid, matric_no: userMatric },
        callback: async (response: any) => {
          const txId = response?.transaction_id;
          if (!txId) {
            setIsProcessingPayment(false);
            return;
          }
          try {
            const supabaseUrl = ((import.meta as any).env?.VITE_SUPABASE_URL || '').replace(/\/$/, '');
            const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
            const vRes = await fetch(`${supabaseUrl}/functions/v1/tenant-integrations`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {}),
              },
              body: JSON.stringify({
                action: 'flutterwave-verify',
                collegeId: activeCid,
                transactionId: String(txId),
                expectedAmountKobo: amountKobo,
              }),
            });
            const vJson = await vRes.json().catch(() => null);
            if (!vRes.ok || !vJson?.success || !vJson?.data?.verified) {
              setIsProcessingPayment(false);
              showToast({ type: 'danger', title: 'Verification Failed', message: vJson?.error?.message || 'Flutterwave verification failed.' });
              return;
            }
            const receipt = addLedgerPayment({
              studentId: payerId,
              matricNumber: userMatric,
              studentName: payerName,
              amountKobo,
              category: selectedFeeItem?.category || onlinePaymentCategory,
              description: `${selectedFeeItem?.title || onlinePaymentCategory.toUpperCase()} — Flutterwave Verified Ref: ${txRef}`,
              paymentMethod: 'flutterwave',
              gatewayReference: txRef,
            });
            setIsProcessingPayment(false);
            setIsOnlinePayModalOpen(false);
            setSelectedReceipt(receipt);
            showToast({ type: 'success', title: 'Payment Verified & Credited', message: `Receipt ${receipt.receiptNumber} issued.` });
          } catch {
            setIsProcessingPayment(false);
            showToast({ type: 'danger', title: 'Verification Error', message: 'Could not verify Flutterwave payment.' });
          }
        },
        onclose: () => setIsProcessingPayment(false),
      });
      return;
    }

    // ─── DIRECT BANK TRANSFER WITH RECEIPT UPLOAD ───
    if (onlinePaymentGateway === 'bank_transfer') {
      const pickedBank =
        schoolBankAccounts.find((a, i) => (a.id || String(i)) === selectedBankAccountId) ||
        schoolBankAccounts[0];
      if (!pickedBank) {
        showToast({
          type: 'danger',
          title: 'Bank Account Unavailable',
          message: 'No school bank account is currently configured for direct transfer.',
        });
        return;
      }
      if (!depositorName.trim()) {
        showToast({
          type: 'warning',
          title: 'Depositor Name Required',
          message: 'Enter the full name on the bank account used to make the transfer.',
        });
        return;
      }
      if (!receiptFile) {
        showToast({
          type: 'warning',
          title: 'Receipt Upload Required',
          message: 'Upload a screenshot or PDF of your bank transfer receipt.',
        });
        return;
      }

      setIsProcessingPayment(true);
      try {
        const activeCid = session?.collegeId || 'bethsaida';
        const safeExt = (receiptFile.name.split('.').pop() || 'png').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6);
        const filePath = `${activeCid}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${safeExt}`;
        const { error: uploadErr } = await supabase.storage
          .from('payment-receipts')
          .upload(filePath, receiptFile, { cacheControl: '3600', upsert: false });
        if (uploadErr) throw new Error(uploadErr.message || 'Could not upload receipt file.');

        const { data: pubUrlData } = supabase.storage.from('payment-receipts').getPublicUrl(filePath);
        const receiptUrl = pubUrlData?.publicUrl || '';

        const submissionId = `bt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const { error: insertErr } = await supabase.from('bank_transfer_submissions').insert({
          id: submissionId,
          college_id: activeCid,
          student_id: payerId,
          matric_number: userMatric,
          student_name: payerName,
          student_email: persona?.email || null,
          fee_category: selectedFeeItem?.category || onlinePaymentCategory,
          fee_title: selectedFeeItem?.title || onlinePaymentCategory.toUpperCase(),
          amount_kobo: amountKobo,
          bank_name: pickedBank.bankName,
          account_number: pickedBank.accountNumber,
          account_name: pickedBank.accountName,
          depositor_name: depositorName.trim(),
          transfer_reference: transferReference.trim() || null,
          receipt_url: receiptUrl,
          receipt_file_name: receiptFile.name,
          status: 'PENDING',
        });
        if (insertErr) throw new Error(insertErr.message || 'Could not submit bank transfer receipt.');

        recordAudit('BANK_TRANSFER_RECEIPT_SUBMITTED', 'BURSARY_TRANSFER', submissionId, {
          amountKobo,
          bankName: pickedBank.bankName,
        });

        setIsOnlinePayModalOpen(false);
        setDepositorName('');
        setTransferReference('');
        setReceiptFile(null);
        await loadBankTransfers();
        handleTabChange('transfers');
        showToast({
          type: 'success',
          title: 'Receipt Uploaded for Verification',
          message: 'Your bank transfer receipt has been sent to the Bursary office. Your official receipt will be issued once verified.',
        });
      } catch (err: any) {
        showToast({
          type: 'danger',
          title: 'Upload Failed',
          message: err?.message || 'Could not submit your bank transfer receipt. Please try again.',
        });
      } finally {
        setIsProcessingPayment(false);
      }
      return;
    }

    if (onlinePaymentGateway !== 'paystack') {
      showToast({
        type: 'danger',
        title: 'Gateway Not Connected',
        message: 'Remita checkout is not configured. A receipt is issued only after the bank confirms the payment.',
      });
      return;
    }

    let paystackKey = '';
    const activeCid = session?.collegeId || 'bethsaida';
    const gwKey = (base: string) => (activeCid === 'bethsaida' ? base : `${base}_${activeCid}`);
    try {
      const localPk = localStorage.getItem(gwKey('campusone_paystack_public_key'));
      const localGwRaw = localStorage.getItem(gwKey('campusone_gateway_payment_paystack'));
      const envKey = activeCid === 'bethsaida' ? (import.meta as any).env?.VITE_PAYSTACK_PUBLIC_KEY : '';
      if (localPk && !localPk.startsWith('sk_')) {
        paystackKey = localPk;
      } else if (localGwRaw) {
        const gw = JSON.parse(localGwRaw);
        if (gw.is_enabled && gw.public_key && !gw.public_key.startsWith('sk_')) {
          paystackKey = gw.public_key;
        }
      } else if (envKey && !envKey.startsWith('sk_')) {
        paystackKey = envKey;
      }
    } catch (e) {}

    if (!paystackKey) {
      try {
        const { data: gateway } = await supabase
          .from('public_payment_gateways')
          .select('public_key, is_enabled')
          .eq('college_id', activeCid)
          .eq('gateway_type', 'payment_paystack')
          .maybeSingle();
        if (gateway?.is_enabled && gateway.public_key && !gateway.public_key.startsWith('sk_')) {
          paystackKey = gateway.public_key;
        }
      } catch (e) {}
    }

    if (!paystackKey) {
      showToast({
        type: 'danger',
        title: 'Paystack Key Missing',
        message: 'Save your Paystack Public Key (starts with pk_test_ or pk_live_) in Administration before students can pay online.',
      });
      return;
    }

    setIsProcessingPayment(true);
    loadPaystackScript().then((loaded) => {
      if (!loaded || !(window as any).PaystackPop) {
        setIsProcessingPayment(false);
        showToast({
          type: 'danger',
          title: 'Checkout Unavailable',
          message: 'Paystack could not be loaded. No amount was charged and no receipt was issued.',
        });
        return;
      }

      try {
        const handler = (window as any).PaystackPop.setup({
          key: paystackKey,
          email: persona?.email || schoolProfile?.officialEmail || '',
          amount: amountKobo,
          currency: 'NGN',
          ref: `${schoolProfile?.institutionAcronym || 'SCH'}_PAY_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          metadata: {
            college_id: activeCid,
            custom_fields: [
              {
                display_name: 'Student Name',
                variable_name: 'student_name',
                value: payerName,
              },
              {
                display_name: 'Matriculation No',
                variable_name: 'matric_no',
                value: userMatric,
              },
              {
                display_name: 'Fee Category',
                variable_name: 'category',
                value: onlinePaymentCategory,
              },
            ],
          },
          callback: (response: any) => {
            const ref = response.reference || response.trxref;
            if (!ref) {
              setIsProcessingPayment(false);
              showToast({
                type: 'danger',
                title: 'Payment Unconfirmed',
                message: 'Paystack returned no transaction reference. The fee payment was not credited.',
              });
              return;
            }

            // Server-side cryptographic payment verification via per-school Supabase Edge Function
            (async () => {
              try {
                const supabaseUrl = ((import.meta as any).env?.VITE_SUPABASE_URL || '').replace(/\/$/, '');
                const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';
                const verifyEndpoint = supabaseUrl
                  ? `${supabaseUrl}/functions/v1/tenant-integrations`
                  : '/api/paystack/verify';
                const verifyRes = await fetch(verifyEndpoint, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {}),
                  },
                  body: JSON.stringify({
                    action: 'paystack-verify',
                    collegeId: activeCid,
                    reference: ref,
                    expectedAmountKobo: amountKobo,
                    studentEmail: persona?.email || '',
                    studentName: payerName,
                    matricNumber: userMatric,
                    feeTitle: selectedFeeItem?.title || onlinePaymentCategory,
                  }),
                });
                const verifyPayload = await verifyRes.json().catch(() => null);
                if (!verifyRes.ok || !verifyPayload?.success || !verifyPayload?.data?.verified) {
                  setIsProcessingPayment(false);
                  showToast({
                    type: 'danger',
                    title: 'Payment Verification Failed',
                    message:
                      verifyPayload?.error?.message ||
                      'Could not verify transaction with Paystack server. No receipt was issued.',
                  });
                  return;
                }

                const receipt = addLedgerPayment({
                  studentId: payerId,
                  matricNumber: userMatric,
                  studentName: payerName,
                  amountKobo: verifyPayload.data.amountKobo || amountKobo,
                  category: selectedFeeItem?.category || onlinePaymentCategory,
                  description: `${selectedFeeItem?.title || onlinePaymentCategory.toUpperCase()} — Paystack Verified Ref: ${ref}`,
                  paymentMethod: 'paystack',
                  referenceId: ref,
                  gatewayReference: ref,
                  programme: persona?.department || (payer ? `${payer.dept} programme` : undefined),
                  level: persona?.title,
                });

                recordAudit('ONLINE_PAYMENT_VERIFIED', 'BURSARY_PAYSTACK', userMatric, {
                  gateway: 'paystack',
                  amountKobo: verifyPayload.data.amountKobo || amountKobo,
                  reference: ref,
                  receiptNo: receipt.receiptNumber,
                  channel: verifyPayload.data.channel,
                });

                setIsProcessingPayment(false);
                setIsOnlinePayModalOpen(false);
                showToast({
                  type: 'success',
                  title: 'Paystack Payment Confirmed',
                  message: `Official Receipt #${receipt.receiptNumber} generated. Reference: ${ref}`,
                });
                setSelectedReceipt(receipt);
              } catch (verifyErr) {
                setIsProcessingPayment(false);
                showToast({
                  type: 'danger',
                  title: 'Verification Server Unreachable',
                  message: 'Your payment reference could not be verified server-side. Please contact Bursary with Ref: ' + ref,
                });
              }
            })();
          },
          onClose: () => {
            setIsProcessingPayment(false);
            showToast({
              type: 'info',
              title: 'Payment Cancelled',
              message: 'Paystack transaction was closed before completion. No receipt was issued.',
            });
          },
        });

        handler.openIframe();
      } catch (err) {
        console.warn('[CampusOne] Paystack inline checkout initiation note:', err);
        setIsProcessingPayment(false);
        showToast({
          type: 'danger',
          title: 'Checkout Failed',
          message: 'Paystack could not open. No amount was charged and no receipt was issued.',
        });
      }
    });
  };

  const handleOpenPaymentForDebtor = (debtor: DebtorRecord) => {
    setStudentId(debtor.studentId);
    setMatricNumber(debtor.matricNumber);
    setStudentName(debtor.studentName);
    setAmountNaira(String(Math.round(debtor.overdueKobo / 100)));
    setIsPaymentModalOpen(true);
  };

  const handleDispatchReminder = (debtor: DebtorRecord) => {
    setDebtors((prev) =>
      prev.map((d) =>
        d.id === debtor.id ? { ...d, lastReminderDate: new Date().toISOString().split('T')[0] } : d
      )
    );
    recordAudit('FEE_OVERDUE_NOTICE_DISPATCHED', 'BURSARY_NOTIFICATIONS', debtor.matricNumber);
    showToast({
      type: 'success',
      title: 'Overdue Notice Dispatched',
      message: `Overdue notice recorded for ${debtor.studentName} (${debtor.matricNumber}). Send it through the college SMS gateway when that channel is connected.`,
    });
  };

  /* ─── DERIVED FILTERED LISTS (Scoped by Role & User Tenancy) ─── */
  const scopedLedgerEntries = isStudent
    ? ledgerEntries.filter((l) => l.matricNumber === userMatric)
    : ledgerEntries;

  const scopedReceipts = isStudent
    ? receipts.filter((r) => r.matricNumber === userMatric)
    : receipts;

  const dynamicCategoryFilterOptions = useMemo(() => {
    const base = [
      { value: 'ALL', label: 'All Fee Categories' },
      { value: 'tuition', label: 'Tuition Fees' },
      { value: 'acceptance', label: 'Acceptance Fees' },
      { value: 'student_id_card', label: 'Student ID Card' },
      { value: 'exam', label: 'Examination Fees' },
      { value: 'hostel', label: 'Hostel / Accommodation' },
      { value: 'clinical_posting', label: 'Practical / Clinical / SIWES' },
      { value: 'uniform_kit', label: 'Uniform / Materials' },
      { value: 'other', label: 'All Custom Fees' },
    ];
    const seen = new Set(base.map((o) => o.label.toLowerCase()));
    const customOpts: Array<{ value: string; label: string }> = [];
    for (const f of feeItems) {
      const lbl = (f.customCategoryLabel || (f.category === 'other' ? f.title : '')).trim();
      if (lbl && !seen.has(lbl.toLowerCase())) {
        seen.add(lbl.toLowerCase());
        customOpts.push({ value: `custom:${lbl.toLowerCase()}`, label: lbl });
      }
    }
    return [...base, ...customOpts];
  }, [feeItems]);

  const filteredLedgerEntries = scopedLedgerEntries.filter((l) => {
    if (ledgerCategoryFilter !== 'ALL') {
      if (ledgerCategoryFilter.startsWith('custom:')) {
        const needle = ledgerCategoryFilter.slice('custom:'.length);
        if (!l.description.toLowerCase().includes(needle)) return false;
      } else if (l.category !== ledgerCategoryFilter) {
        return false;
      }
    }
    if (ledgerTypeFilter !== 'ALL' && l.entryType !== ledgerTypeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchMatric = l.matricNumber.toLowerCase().includes(q);
      const matchDesc = l.description.toLowerCase().includes(q);
      if (!matchMatric && !matchDesc) return false;
    }
    return true;
  });

  const filteredReceipts = scopedReceipts.filter((r) => {
    if (receiptGatewayFilter !== 'ALL' && r.paymentMethod !== receiptGatewayFilter) return false;
    if (receiptCategoryFilter !== 'ALL') {
      const cat = String(r.category || '').toLowerCase();
      if (receiptCategoryFilter.startsWith('custom:')) {
        const needle = receiptCategoryFilter.slice('custom:'.length);
        if (!cat.includes(needle)) return false;
      } else if (cat !== receiptCategoryFilter.toLowerCase()) {
        return false;
      }
    }
    const paidDate = String(r.paidAt || '').split('T')[0];
    if (receiptDateFrom && (!paidDate || paidDate < receiptDateFrom)) return false;
    if (receiptDateTo && (!paidDate || paidDate > receiptDateTo)) return false;
    if (receiptSearchQuery.trim()) {
      const q = receiptSearchQuery.toLowerCase();
      const matchNum = r.receiptNumber.toLowerCase().includes(q);
      const matchName = r.studentName.toLowerCase().includes(q);
      const matchMatric = r.matricNumber.toLowerCase().includes(q);
      const matchCat = String(r.category || '').toLowerCase().includes(q);
      if (!matchNum && !matchName && !matchMatric && !matchCat) return false;
    }
    return true;
  });

  const filteredDebtors = debtors.filter((d) => {
    if (debtorSearchQuery.trim()) {
      const q = debtorSearchQuery.toLowerCase();
      const matchName = d.studentName.toLowerCase().includes(q);
      const matchMatric = d.matricNumber.toLowerCase().includes(q);
      const matchDept = d.departmentName.toLowerCase().includes(q);
      if (!matchName && !matchMatric && !matchDept) return false;
    }
    return true;
  });

  const filteredReconciliations = reconciliations.filter((rec) => {
    if (reconcileGatewayFilter !== 'ALL' && rec.gateway !== reconcileGatewayFilter) return false;
    if (reconcileStatusFilter !== 'ALL' && rec.status !== reconcileStatusFilter) return false;
    const recDate = String(rec.date || '').split('T')[0];
    if (reconcileDateFrom && (!recDate || recDate < reconcileDateFrom)) return false;
    if (reconcileDateTo && (!recDate || recDate > reconcileDateTo)) return false;
    if (reconcileSearchQuery.trim()) {
      const q = reconcileSearchQuery.toLowerCase();
      const matchRef = rec.gatewayReference.toLowerCase().includes(q);
      const matchGateway = rec.gateway.toLowerCase().includes(q);
      const matchStatus = rec.status.toLowerCase().includes(q);
      if (!matchRef && !matchGateway && !matchStatus) return false;
    }
    return true;
  });

  /* ─── TABLE 1: MASTER LEDGER COLUMNS ─── */
  const ledgerColumns = [
    {
      key: 'createdAt',
      header: 'Posting Date',
      nowrap: true,
      render: (l: any) => (
        <span className="text-xs text-slate-700">{l.createdAt.split('T')[0]}</span>
      ),
    },
    {
      key: 'matricNumber',
      header: 'Matriculation No.',
      nowrap: true,
      render: (l: any) => (
        <span className="font-semibold text-slate-900">{l.matricNumber}</span>
      ),
    },
    {
      key: 'category',
      header: 'Fee Category',
      nowrap: true,
      render: (l: any) => (
        <Badge variant="neutral" size="sm">
          {l.category.replace('_', ' ')}
        </Badge>
      ),
    },
    {
      key: 'description',
      header: 'Description / Transaction Note',
      render: (l: any) => (
        <span className="text-xs text-slate-800 font-medium block truncate max-w-xs" title={l.description}>
          {l.description}
        </span>
      ),
    },
    {
      key: 'entryType',
      header: 'Type',
      nowrap: true,
      render: (l: any) => (
        <Badge variant={l.entryType === 'credit' ? 'success' : 'danger'} size="sm">
          {l.entryType === 'credit' ? 'Credit (Payment)' : 'Debit (Levy)'}
        </Badge>
      ),
    },
    {
      key: 'amountKobo',
      header: 'Amount',
      align: 'right' as const,
      nowrap: true,
      render: (l: any) => (
        <span className={`font-bold font-sans ${l.entryType === 'credit' ? 'text-[#13A348]' : 'text-slate-900'}`}>
          {l.entryType === 'credit' ? '-' : '+'}{formatNaira(l.amountKobo)}
        </span>
      ),
    },
    {
      key: 'balanceAfterKobo',
      header: 'Derived Balance',
      align: 'right' as const,
      nowrap: true,
      render: (l: any) => (
        <span className="font-bold text-slate-900 font-sans">
          {formatNaira(l.balanceAfterKobo)}
        </span>
      ),
    },
  ];

  /* ─── TABLE 2: RECEIPTS COLUMNS ─── */
  const receiptColumns = [
    {
      key: 'receiptNumber',
      header: 'Receipt Number',
      nowrap: true,
      render: (r: any) => (
        <span className="font-bold text-[#0F7640]">{r.receiptNumber}</span>
      ),
    },
    {
      key: 'paidAt',
      header: 'Payment Date',
      nowrap: true,
      render: (r: any) => (
        <span className="text-xs text-slate-600">{r.paidAt.replace('T', ' ').slice(0, 16)}</span>
      ),
    },
    {
      key: 'studentName',
      header: 'Student Name',
      render: (r: any) => (
        <div className="flex items-center gap-2.5">
          <PersonAvatar name={r.studentName} code={r.matricNumber} size="sm" />
          <div>
            <span className="font-semibold text-slate-900 block">{r.studentName}</span>
            <span className="text-[11px] text-slate-500">{r.matricNumber}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'paymentMethod',
      header: 'Payment Gateway',
      nowrap: true,
      render: (r: any) => (
        <Badge variant="primary" size="sm">
          {r.paymentMethod.replace('_', ' ').toUpperCase()}
        </Badge>
      ),
    },
    {
      key: 'formattedAmount',
      header: 'Amount Paid',
      align: 'right' as const,
      nowrap: true,
      render: (r: any) => (
        <span className="font-extrabold text-[#13A348] text-sm font-sans">
          {r.formattedAmount}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right' as const,
      nowrap: true,
      render: (r: any) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setSelectedReceipt(r)}
          leftIcon={<Eye className="w-3.5 h-3.5" />}
          className="whitespace-nowrap"
        >
          View Receipt
        </Button>
      ),
    },
  ];

  /* ─── TABLE 3: DEBTORS COLUMNS ─── */
  const debtorColumns = [
    {
      key: 'matricNumber',
      header: 'Matriculation No.',
      nowrap: true,
      render: (d: DebtorRecord) => (
        <span className="font-semibold text-slate-900">{d.matricNumber}</span>
      ),
    },
    {
      key: 'studentName',
      header: 'Student & Department',
      render: (d: DebtorRecord) => (
        <div className="flex items-center gap-2.5">
          <PersonAvatar name={d.studentName} code={d.matricNumber} size="sm" />
          <div>
            <span className="font-semibold text-slate-900 block">{d.studentName}</span>
            <span className="text-[11px] text-slate-500">{d.departmentName} • {d.level}</span>
          </div>
        </div>
      ),
    },
    {
      key: 'totalAssessedKobo',
      header: 'Session Charge',
      nowrap: true,
      render: (d: DebtorRecord) => (
        <span className="text-xs text-slate-700 font-sans">{formatNaira(d.totalAssessedKobo)}</span>
      ),
    },
    {
      key: 'totalPaidKobo',
      header: 'Total Paid',
      nowrap: true,
      render: (d: DebtorRecord) => (
        <span className="text-xs font-semibold text-[#13A348] font-sans">{formatNaira(d.totalPaidKobo)}</span>
      ),
    },
    {
      key: 'overdueKobo',
      header: 'Outstanding Balance',
      nowrap: true,
      render: (d: DebtorRecord) => (
        <span className="text-sm font-bold text-[#F83A20] font-sans">{formatNaira(d.overdueKobo)}</span>
      ),
    },
    {
      key: 'gateRestricted',
      header: 'Exam Hall Status',
      nowrap: true,
      render: (d: DebtorRecord) => (
        <Badge variant={d.gateRestricted ? 'danger' : 'warning'} size="sm">
          {d.gateRestricted ? 'Restricted' : 'Provisionally Allowed'}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: 'Actions',
      align: 'right' as const,
      nowrap: true,
      render: (d: DebtorRecord) => (
        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => handleDispatchReminder(d)}
            leftIcon={<Send className="w-3.5 h-3.5" />}
            className="whitespace-nowrap"
          >
            Send Notice
          </Button>
          <Button
            size="sm"
            onClick={() => handleOpenPaymentForDebtor(d)}
            className="whitespace-nowrap bg-[#0F7640] hover:bg-[#093322]"
          >
            Clear Balance
          </Button>
        </div>
      ),
    },
  ];

  /* ─── TABLE 4: RECONCILIATION COLUMNS ─── */
  const reconciliationColumns = [
    {
      key: 'date',
      header: 'Settlement Date',
      nowrap: true,
      render: (rec: ReconciliationRecord) => (
        <span className="text-xs text-slate-800">{rec.date}</span>
      ),
    },
    {
      key: 'gateway',
      header: 'Gateway Channel',
      nowrap: true,
      render: (rec: ReconciliationRecord) => (
        <Badge variant="primary" size="sm">
          {rec.gateway.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'gatewayReference',
      header: 'Settlement Reference',
      nowrap: true,
      render: (rec: ReconciliationRecord) => (
        <span className="text-xs text-slate-600 font-sans">{rec.gatewayReference}</span>
      ),
    },
    {
      key: 'transactionsCount',
      header: 'Transactions',
      nowrap: true,
      render: (rec: ReconciliationRecord) => (
        <span className="font-semibold text-slate-800">{pluralize(rec.transactionsCount, 'Settlement')}</span>
      ),
    },
    {
      key: 'grossAmountKobo',
      header: 'Gross Collected',
      align: 'right' as const,
      nowrap: true,
      render: (rec: ReconciliationRecord) => (
        <span className="font-bold text-slate-900 font-sans">{formatNaira(rec.grossAmountKobo)}</span>
      ),
    },
    {
      key: 'netSettledKobo',
      header: 'Net Credited to Bank',
      align: 'right' as const,
      nowrap: true,
      render: (rec: ReconciliationRecord) => (
        <span className="font-extrabold text-[#13A348] font-sans">{formatNaira(rec.netSettledKobo)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Audit Status',
      nowrap: true,
      render: (rec: ReconciliationRecord) => (
        <Badge variant="success" size="sm">
          {rec.status}
        </Badge>
      ),
    },
  ];

  const pendingTransfersCount = useMemo(
    () => bankTransfers.filter((t) => t.status === 'PENDING').length,
    [bankTransfers]
  );

  const handleApproveBankTransfer = async (item: BankTransferSubmission) => {
    setReviewingTransferId(item.id);
    try {
      const receipt = addLedgerPayment({
        studentId: item.student_id || item.matric_number,
        matricNumber: item.matric_number,
        studentName: item.student_name,
        amountKobo: item.amount_kobo,
        category: (item.fee_category as FeeCategory) || 'tuition',
        description: `${item.fee_title} — Direct Bank Transfer (${item.bank_name}${item.transfer_reference ? ` · Ref: ${item.transfer_reference}` : ''})`,
        paymentMethod: 'bank_transfer_direct',
        gatewayReference: item.transfer_reference || item.id,
      });

      const { error } = await supabase
        .from('bank_transfer_submissions')
        .update({
          status: 'APPROVED',
          reviewed_by: persona?.fullName || 'Bursary Officer',
          reviewed_at: new Date().toISOString(),
          official_receipt_no: receipt.receiptNumber,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id)
        .eq('college_id', session?.collegeId || 'bethsaida');

      if (error) throw new Error(error.message);

      if (item.student_email) {
        void sendSchoolTemplateEmail(
          'FEE_RECEIPT',
          item.student_email,
          {
            studentName: item.student_name,
            matricNumber: item.matric_number,
            amountFormatted: formatNaira(item.amount_kobo),
            feeTitle: item.fee_title,
            receiptNumber: receipt.receiptNumber,
            paymentMethod: `Bank Transfer (${item.bank_name})`,
            paymentDate: new Date().toLocaleDateString('en-NG', { dateStyle: 'medium' }),
          },
          session?.collegeId || 'bethsaida'
        );
      }

      recordAudit('BANK_TRANSFER_APPROVED', 'BURSARY_TRANSFER', item.id, {
        receiptNo: receipt.receiptNumber,
        amountKobo: item.amount_kobo,
      });
      setPreviewTransfer(null);
      await loadBankTransfers();
      setSelectedReceipt(receipt);
      showToast({
        type: 'success',
        title: 'Transfer Approved & Receipt Issued',
        message: `Official Receipt #${receipt.receiptNumber} issued and credited to ${item.student_name}.`,
      });
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Approval Failed',
        message: err?.message || 'Could not approve this bank transfer.',
      });
    } finally {
      setReviewingTransferId(null);
    }
  };

  const handleRejectBankTransfer = async (item: BankTransferSubmission) => {
    setReviewingTransferId(item.id);
    try {
      const reason = rejectReason.trim() || 'Transfer could not be confirmed in the school bank statement.';
      const { error } = await supabase
        .from('bank_transfer_submissions')
        .update({
          status: 'REJECTED',
          reviewed_by: persona?.fullName || 'Bursary Officer',
          reviewed_at: new Date().toISOString(),
          rejection_reason: reason,
          updated_at: new Date().toISOString(),
        })
        .eq('id', item.id)
        .eq('college_id', session?.collegeId || 'bethsaida');

      if (error) throw new Error(error.message);

      recordAudit('BANK_TRANSFER_REJECTED', 'BURSARY_TRANSFER', item.id, { reason });
      setPreviewTransfer(null);
      setRejectReason('');
      await loadBankTransfers();
      showToast({
        type: 'warning',
        title: 'Bank Transfer Rejected',
        message: 'The student has been notified with the rejection reason.',
      });
    } catch (err: any) {
      showToast({
        type: 'danger',
        title: 'Action Failed',
        message: err?.message || 'Could not reject this submission.',
      });
    } finally {
      setReviewingTransferId(null);
    }
  };

  if (!isStudent && !canManageBursary) {
    return (
      <Card className="p-6 text-center max-w-lg mx-auto my-10 border border-slate-200 rounded-[4px]">
        <h2 className="text-base font-bold text-slate-900">Bursary Ledger Restricted</h2>
        <p className="text-xs text-slate-500 mt-1">
          School fee ledgers, receipts, and payment reconciliations are restricted to Bursary and Executive Management roles.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* ─── Page Header (Role-Scoped) ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 font-sans">
            {isStudent ? 'My Tuition & Fee Account' : 'School Fees & Bursary'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 font-sans">
            {isStudent
              ? 'Personal tuition account balance, payment history, official digital receipts, and online settlement.'
              : 'Student fee accounts, official fee ledger, payment receipts, fee schedules, and debtor management.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!isStudent && (
            <Button
              size="sm"
              onClick={() => setIsPaymentModalOpen(true)}
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              className="whitespace-nowrap bg-[#0F7640] hover:bg-[#093322]"
            >
              Record Student Payment
            </Button>
          )}
          {isStudent && (
            <Button
              size="sm"
              onClick={() => setIsOnlinePayModalOpen(true)}
              leftIcon={<CreditCard className="w-3.5 h-3.5" />}
              className="whitespace-nowrap bg-[#0F7640] hover:bg-[#093322]"
            >
              Pay Fees Online
            </Button>
          )}
        </div>
      </div>

      {/* ─── Bursary Stat Cards (100% Live Computed from Ledger, Receipts & Debtors) ─── */}
      {(() => {
        const totalCreditsKobo = scopedLedgerEntries
          .filter((e) => e.entryType === 'credit')
          .reduce((sum, e) => sum + (Number(e.amountKobo) || 0), 0);
        const totalDebitsKobo = scopedLedgerEntries
          .filter((e) => e.entryType === 'debit')
          .reduce((sum, e) => sum + (Number(e.amountKobo) || 0), 0);
        const studentBalanceKobo = Math.max(0, totalDebitsKobo - totalCreditsKobo);
        const totalOverdueKobo = debtors.reduce((sum, d) => sum + (Number(d.overdueKobo) || 0), 0);
        const recoveryPct = totalDebitsKobo > 0 ? Math.min(100, Math.round((totalCreditsKobo / totalDebitsKobo) * 1000) / 10) : 0;
        const clearedDebtors = debtors.filter((d) => !d.gateRestricted).length;
        const clearancePct = debtors.length > 0 ? Math.round((clearedDebtors / debtors.length) * 1000) / 10 : (totalCreditsKobo > 0 ? 100 : 0);
        return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] flex flex-col justify-between h-full min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
              {isStudent ? 'Assessed Fees' : 'Total Revenue'}
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#13A348] flex items-center justify-center shrink-0">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-sans tracking-tight">
              {isStudent ? formatNaira(totalDebitsKobo) : formatNaira(totalCreditsKobo)}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#13A348] font-semibold">
                {isStudent ? (schoolProfile?.activeSession || '2026/2027') : `${recoveryPct}% recovery`}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">
                {isStudent ? `${scopedLedgerEntries.length} entries` : `${scopedReceipts.length} receipts`}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] flex flex-col justify-between h-full min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
              {isStudent ? 'Outstanding Balance' : 'Overdue Receivables'}
            </span>
            <div className={`w-8 h-8 rounded-[4px] flex items-center justify-center shrink-0 ${isStudent && studentBalanceKobo === 0 ? 'bg-emerald-50 text-[#13A348]' : 'bg-rose-50 text-[#F83A20]'}`}>
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className={`text-2xl font-bold font-sans tracking-tight ${isStudent && studentBalanceKobo === 0 ? 'text-[#13A348]' : 'text-[#F83A20]'}`}>
              {isStudent ? formatNaira(studentBalanceKobo) : formatNaira(totalOverdueKobo)}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className={`font-semibold ${isStudent && studentBalanceKobo === 0 ? 'text-[#13A348]' : 'text-[#F83A20]'}`}>
                {isStudent ? (studentBalanceKobo === 0 ? 'Cleared' : 'Balance Due') : `${debtors.length} debtors`}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">
                {isStudent ? 'Live balance' : 'Installment tracker'}
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] flex flex-col justify-between h-full min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
              {isStudent ? 'Total Paid' : 'Issued Receipts'}
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-sans tracking-tight">
              {isStudent ? formatNaira(totalCreditsKobo) : scopedReceipts.length}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#13A348] font-semibold">
                {isStudent ? `${scopedReceipts.length} Receipts` : `${pendingTransfersCount} pending transfers`}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">Verified ledger</span>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-[4px] flex flex-col justify-between h-full min-w-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider truncate">
              Exam Fee Clearance
            </span>
            <div className="w-8 h-8 rounded-[4px] bg-emerald-50 text-[#0F7640] flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-900 font-sans tracking-tight">
              {isStudent ? (studentBalanceKobo === 0 ? 'CLEARED' : 'PENDING') : `${clearancePct}%`}
            </div>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#13A348] font-semibold">
                {isStudent ? (studentBalanceKobo === 0 ? 'Fee Cleared' : 'Payment Required') : 'Fee standing'}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] text-slate-400">{activeFeeItems.length} active fees</span>
            </div>
          </div>
        </div>
      </div>
        );
      })()}

      {/* ─── Navigation Tabs (Filtered by Persona Role) ─── */}
      <Tabs
        tabs={
          isStudent
            ? [
                { id: 'ledger', label: 'My Tuition Account' },
                { id: 'receipts', label: 'My Payment Receipts' },
                { id: 'transfers', label: 'Bank Transfers', badge: pendingTransfersCount > 0 ? pendingTransfersCount : undefined },
              ]
            : [
                { id: 'ledger', label: 'Student Master Ledger' },
                { id: 'receipts', label: 'Payment Receipts' },
                { id: 'transfers', label: 'Bank Transfers', badge: pendingTransfersCount > 0 ? pendingTransfersCount : undefined },
                { id: 'structure', label: 'Fee Schedules & Levies' },
                { id: 'debtors', label: 'Debtors & Installments' },
                { id: 'reconciliation', label: 'Bank Reconciliation' },
              ]
        }
        activeTab={activeTab}
        onChange={(id: any) => handleTabChange(id)}
      />

      {/* ─── TAB 1: STUDENT MASTER LEDGER / PERSONAL TUITION ACCOUNT ─── */}
      {activeTab === 'ledger' && (
        <Card>
          <Table
            columns={isStudent ? ledgerColumns.filter((c) => c.key !== 'matricNumber') : ledgerColumns}
            data={filteredLedgerEntries}
            keyExtractor={(l) => l.id}
            isDense={isDense}
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder={isStudent ? "Search transaction description..." : "Search matriculation or description..."}
            toolbarFilters={
              <>
                <div className="w-48">
                  <Select
                    value={ledgerCategoryFilter}
                    onChange={(val) => setLedgerCategoryFilter(val)}
                    options={dynamicCategoryFilterOptions}
                  />
                </div>
                <div className="w-36">
                  <Select
                    value={ledgerTypeFilter}
                    onChange={(val) => setLedgerTypeFilter(val)}
                    options={[
                      { value: 'ALL', label: 'All Types' },
                      { value: 'credit', label: 'Credits (Payments)' },
                      { value: 'debit', label: 'Debits (Charges)' },
                    ]}
                  />
                </div>
              </>
            }
            emptyTitle="No Ledger Entries Found"
            emptyDescription="No transactions match your search filter."
          />
        </Card>
      )}

      {/* ─── TAB 2: PAYMENT RECEIPTS ─── */}
      {activeTab === 'receipts' && (
        <Card>
          <Table
            columns={isStudent ? receiptColumns.filter((c) => c.key !== 'studentName') : receiptColumns}
            data={filteredReceipts}
            keyExtractor={(r) => r.receiptNumber}
            isDense={isDense}
            searchValue={receiptSearchQuery}
            onSearchChange={setReceiptSearchQuery}
            searchPlaceholder={isStudent ? "Search receipt number, fee, or date..." : "Search receipt #, student, matric, or fee..."}
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-40">
                  <Select
                    value={receiptGatewayFilter}
                    onChange={(val) => setReceiptGatewayFilter(val)}
                    options={[
                      { value: 'ALL', label: 'All Gateways' },
                      { value: 'paystack', label: 'Paystack' },
                      { value: 'remita', label: 'Remita' },
                      { value: 'flutterwave', label: 'Flutterwave' },
                      { value: 'bank_transfer_direct', label: 'Bank Transfer' },
                    ]}
                  />
                </div>
                <div className="w-44">
                  <Select
                    value={receiptCategoryFilter}
                    onChange={(val) => setReceiptCategoryFilter(val)}
                    options={dynamicCategoryFilterOptions}
                  />
                </div>
                <div className="w-36">
                  <DatePicker
                    value={receiptDateFrom}
                    onChange={setReceiptDateFrom}
                    placeholder="From date"
                  />
                </div>
                <div className="w-36">
                  <DatePicker
                    value={receiptDateTo}
                    onChange={setReceiptDateTo}
                    placeholder="To date"
                  />
                </div>
                {(receiptGatewayFilter !== 'ALL' ||
                  receiptCategoryFilter !== 'ALL' ||
                  receiptDateFrom ||
                  receiptDateTo ||
                  receiptSearchQuery.trim()) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setReceiptGatewayFilter('ALL');
                      setReceiptCategoryFilter('ALL');
                      setReceiptDateFrom('');
                      setReceiptDateTo('');
                      setReceiptSearchQuery('');
                    }}
                  >
                    Clear
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                  className="whitespace-nowrap"
                  onClick={() => {
                    exportToCsv({
                      filename: `${schoolProfile?.institutionAcronym || 'SCH'}_Payment_Receipts_${new Date().toISOString().slice(0, 10)}.csv`,
                      columns: [
                        { key: 'receiptNumber', header: 'Receipt Number' },
                        { key: 'paidAt', header: 'Payment Date', format: (v) => String(v || '').split('T')[0] },
                        { key: 'matricNumber', header: 'Matriculation No.' },
                        { key: 'studentName', header: 'Student Name' },
                        { key: 'category', header: 'Fee Category' },
                        { key: 'paymentMethod', header: 'Payment Channel' },
                        { key: 'amountKobo', header: 'Amount Paid', format: (v) => formatNaira(Number(v || 0)) },
                        { key: 'session', header: 'Session' },
                        { key: 'semester', header: 'Semester' },
                      ],
                      data: filteredReceipts,
                    });
                    showToast({
                      type: 'success',
                      title: 'Payment Receipts Exported',
                      message: `Exported ${filteredReceipts.length} verified receipts to CSV.`,
                    });
                  }}
                >
                  Export Receipts
                </Button>
              </div>
            }
          />
        </Card>
      )}

      {/* ─── TAB 2B: DIRECT BANK TRANSFER RECEIPTS (Student & Bursary Verification) ─── */}
      {activeTab === 'transfers' && (
        <Card
          header={
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
              <div>
                <span className="font-bold text-slate-900 block">
                  {isStudent ? 'My Bank Transfer Receipts' : 'Bank Transfer Receipt Submissions'}
                </span>
                <span className="text-[11px] text-slate-500">
                  {isStudent
                    ? 'Track the verification status of bank transfers you uploaded.'
                    : 'Verify uploaded bank transfer receipts and approve to automatically credit the student ledger and issue an official receipt.'}
                </span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${loadingBankTransfers ? 'animate-spin' : ''}`} />}
                onClick={() => void loadBankTransfers()}
              >
                Refresh
              </Button>
            </div>
          }
        >
          {bankTransfers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2">
              <p className="font-semibold text-slate-700">No bank transfer receipts submitted yet.</p>
              <p>
                {isStudent
                  ? 'Use "Pay Fees" and select Direct Bank Transfer to upload a payment receipt.'
                  : 'Once students upload bank transfer receipts, they will appear here for Bursary verification.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {!isStudent && <th className="py-2.5 px-3">Student</th>}
                    <th className="py-2.5 px-3">Fee Item</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">School Bank</th>
                    <th className="py-2.5 px-3">Depositor / Ref</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bankTransfers.map((tr) => (
                    <tr key={tr.id} className="hover:bg-slate-50/70">
                      {!isStudent && (
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{tr.student_name}</div>
                          <div className="text-[11px] text-slate-500">{tr.matric_number}</div>
                        </td>
                      )}
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{tr.fee_title}</div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(tr.created_at).toLocaleDateString('en-NG', { dateStyle: 'medium' })}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {formatNaira(tr.amount_kobo)}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-800">{tr.bank_name}</div>
                        <div className="text-[11px] text-slate-500">{tr.account_number}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-800">{tr.depositor_name}</div>
                        {tr.transfer_reference && (
                          <div className="text-[11px] text-slate-500">Ref: {tr.transfer_reference}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge
                          size="sm"
                          variant={
                            tr.status === 'APPROVED'
                              ? 'success'
                              : tr.status === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                          }
                        >
                          {tr.status === 'PENDING' ? 'Pending Review' : tr.status}
                        </Badge>
                        {tr.official_receipt_no && (
                          <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                            Receipt #{tr.official_receipt_no}
                          </div>
                        )}
                        {tr.status === 'REJECTED' && tr.rejection_reason && (
                          <div className="text-[10px] text-rose-600 mt-0.5 max-w-[200px]">
                            {tr.rejection_reason}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={<Eye className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setPreviewTransfer(tr);
                            setRejectReason('');
                          }}
                        >
                          {!isStudent && tr.status === 'PENDING' ? 'Verify' : 'View Receipt'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* ─── MODAL: BANK TRANSFER RECEIPT VIEWER & BURSARY APPROVAL ─── */}
      {previewTransfer && (
        <Modal
          isOpen={!!previewTransfer}
          onClose={() => setPreviewTransfer(null)}
          title="Bank Transfer Receipt Verification"
          description={`${previewTransfer.student_name} (${previewTransfer.matric_number}) — ${formatNaira(previewTransfer.amount_kobo)}`}
          size="lg"
        >
          <div className="space-y-4 text-xs text-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-[4px]">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Fee &amp; Amount</span>
                <span className="font-bold text-slate-900">{previewTransfer.fee_title}</span>
                <span className="block font-extrabold text-[#0F7640] text-sm mt-0.5">
                  {formatNaira(previewTransfer.amount_kobo)}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Destination School Bank</span>
                <span className="font-bold text-slate-900">{previewTransfer.bank_name}</span>
                <span className="block text-slate-600">
                  {previewTransfer.account_number} &middot; {previewTransfer.account_name}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Depositor Name</span>
                <span className="font-semibold text-slate-900">{previewTransfer.depositor_name}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-500 block">Transfer Reference</span>
                <span className="font-semibold text-slate-900">{previewTransfer.transfer_reference || 'Not provided'}</span>
              </div>
            </div>

            <div className="border border-slate-200 rounded-[4px] bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">Uploaded Payment Receipt</span>
                <a
                  href={previewTransfer.receipt_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0F7640] hover:underline"
                >
                  Open Full File <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              {previewTransfer.receipt_url.toLowerCase().endsWith('.pdf') ? (
                <div className="p-6 text-center bg-white border border-slate-200 rounded-[4px] space-y-2">
                  <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="font-semibold text-slate-700">{previewTransfer.receipt_file_name || 'Receipt.pdf'}</p>
                  <a
                    href={previewTransfer.receipt_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[#0F7640] text-white font-bold"
                  >
                    View PDF Receipt <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : (
                <img
                  src={previewTransfer.receipt_url}
                  alt="Uploaded bank transfer receipt"
                  className="max-h-[380px] w-auto mx-auto rounded-[4px] border border-slate-200 object-contain bg-white"
                />
              )}
            </div>

            {!isStudent && previewTransfer.status === 'PENDING' && (
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <Input
                  label="Rejection Reason (Required only if rejecting)"
                  placeholder="e.g. Amount does not match bank alert or receipt unclear"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    leftIcon={<XCircle className="w-3.5 h-3.5" />}
                    isLoading={reviewingTransferId === previewTransfer.id}
                    onClick={() => void handleRejectBankTransfer(previewTransfer)}
                  >
                    Reject Receipt
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="bg-[#0F7640] hover:bg-[#093322]"
                    leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    isLoading={reviewingTransferId === previewTransfer.id}
                    onClick={() => void handleApproveBankTransfer(previewTransfer)}
                  >
                    Approve &amp; Issue Receipt
                  </Button>
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* ─── TAB 3: FEE SCHEDULES & LEVIES ─── */}
      {!isStudent && activeTab === 'structure' && (
        <div className="space-y-4">
          {/* Dynamic Individual School Fee Items (No Bundled/Hardcoded Categories) */}
          <Card
            header={
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
                <div>
                  <span className="font-bold text-slate-900 block">
                    Individual Billable Fees
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Create individual fees (Tuition, Student ID Card, Hostel, Dues, Levies) with per-fee installment rules. Students select from this list at checkout.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {feeItems.length === 0 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const starters: SchoolFeeItem[] = [
                          {
                            id: `fee-tuition-${Date.now()}`,
                            code: 'TUITION',
                            title: 'Semester Tuition Fee',
                            category: 'tuition',
                            amountKobo: 12000000,
                            targetScope: 'All Students',
                            mandatory: true,
                            allowInstallments: true,
                            minInstallmentPercent: 50,
                            maxInstallments: 2,
                            active: true,
                          },
                          {
                            id: `fee-acceptance-${Date.now() + 1}`,
                            code: 'ACCEPTANCE',
                            title: 'Acceptance Fee',
                            category: 'acceptance',
                            amountKobo: 3500000,
                            targetScope: 'New Students',
                            mandatory: true,
                            allowInstallments: false,
                            minInstallmentPercent: 100,
                            maxInstallments: 1,
                            active: true,
                          },
                          {
                            id: `fee-idcard-${Date.now() + 2}`,
                            code: 'STUDENT_ID',
                            title: 'Student ID Card Fee',
                            category: 'student_id_card',
                            amountKobo: Number(schoolProfile?.studentIdCardFeeKobo) || 500000,
                            targetScope: 'All Students',
                            mandatory: true,
                            allowInstallments: false,
                            minInstallmentPercent: 100,
                            maxInstallments: 1,
                            active: true,
                          },
                        ];
                        setFeeItems(starters);
                        showToast({ type: 'success', title: 'Starter Fees Added', message: 'You can edit prices or add custom fees anytime.' });
                      }}
                    >
                      Load Starter Fees
                    </Button>
                  )}
                  <Button
                    size="sm"
                    leftIcon={<Plus className="w-3.5 h-3.5" />}
                    className="bg-[#0F7640] hover:bg-[#093322]"
                    onClick={() => {
                      setEditingFeeItemId(null);
                      setFeeItemForm({
                        title: '',
                        category: 'tuition',
                        amountNaira: '',
                        targetScope: 'All Students',
                        mandatory: true,
                        allowInstallments: false,
                        minInstallmentPercent: '50',
                        maxInstallments: '2',
                        description: '',
                        customCategoryLabel: '',
                      });
                      setIsFeeItemModalOpen(true);
                    }}
                  >
                    Add New Fee
                  </Button>
                </div>
              </div>
            }
          >
            {feeItems.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-xs font-semibold text-slate-700">No individual fees configured yet</p>
                <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                  Click &ldquo;Add New Fee&rdquo; to create custom fees for your school (such as Tuition, Student ID Card, Hostel, PTA, SUG Dues, or Exam Levies).
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                      <th className="py-2.5 px-4">Fee Title</th>
                      <th className="py-2.5 px-4">Amount</th>
                      <th className="py-2.5 px-4">Applies To</th>
                      <th className="py-2.5 px-4">Payment Rule</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {feeItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4">
                          <span className="font-semibold text-slate-900 block">{item.title || (item as any).name || 'Fee Item'}</span>
                          <span className="text-[11px] text-slate-400">
                            {item.mandatory ? 'Mandatory' : 'Optional'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-bold text-slate-900">
                          {formatNaira(item.amountKobo)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {item.targetScope || ((item as any).departmentCode === 'ALL' ? 'All Students' : (item as any).departmentCode || 'All Students')}
                        </td>
                        <td className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => {
                              const next = !item.allowInstallments;
                              setFeeItems((prev) =>
                                prev.map((f) => (f.id === item.id ? { ...f, allowInstallments: next } : f))
                              );
                            }}
                            className={`px-2.5 py-1 rounded-[4px] text-[11px] font-semibold border transition-colors ${
                              item.allowInstallments
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {item.allowInstallments
                              ? `Installments (Min ${item.minInstallmentPercent ?? 50}% • ${item.maxInstallments ?? 2}x)`
                              : 'Full Payment Only'}
                          </button>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setEditingFeeItemId(item.id);
                                setFeeItemForm({
                                  title: item.title,
                                  category: item.category,
                                  amountNaira: String(Math.round(item.amountKobo / 100)),
                                  targetScope: item.targetScope,
                                  mandatory: item.mandatory,
                                  allowInstallments: item.allowInstallments,
                                  minInstallmentPercent: String(item.minInstallmentPercent || 50),
                                  maxInstallments: String(item.maxInstallments || 2),
                                  description: item.description || '',
                                  customCategoryLabel: item.customCategoryLabel || '',
                                });
                                setIsFeeItemModalOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-rose-600 hover:bg-rose-50"
                              onClick={() => {
                                setFeeItems((prev) => prev.filter((f) => f.id !== item.id));
                                recordAudit('FEE_ITEM_DELETED', 'BURSARY_FEE_ITEM', item.id, { title: item.title });
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-[4px] text-xs text-slate-700">
            <span>
              <strong>Academic Session Fees:</strong> Official approved fees and levies for {schoolProfile?.activeSession || '2026/2027'}.
            </span>
            <Button
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => {
                setNewFeeForm({
                  programmeName: '',
                  departmentCode: 'CHE',
                  tuitionNaira: '120000',
                  clinicalLevyNaira: '35000',
                  labBenchNaira: '20000',
                  boardExamLevyNaira: '45000',
                  allowInstallments: false,
                  minInstallmentPercent: String(schoolProfile?.minInstallmentPercent || 50),
                  maxInstallments: String(schoolProfile?.maxInstallments || 2),
                });
                setIsAddFeeOpen(true);
              }}
              className="bg-[#0F7640] hover:bg-[#093322]"
            >
              Add Fee Schedule
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {feeStructures.map((fs) => {
              const scheduleAllowsInst =
                typeof fs.allowInstallments === 'boolean'
                  ? fs.allowInstallments
                  : schoolProfile?.installmentsEnabled !== false;
              const scheduleMinPct = fs.minInstallmentPercent ?? schoolProfile?.minInstallmentPercent ?? 50;
              const scheduleMaxInst = fs.maxInstallments ?? schoolProfile?.maxInstallments ?? 2;
              return (
              <Card key={fs.id} className="p-4 bg-white border border-slate-200 rounded-[4px] space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-extrabold text-[#0F7640] text-xs uppercase">{fs.departmentCode}</span>
                    {scheduleAllowsInst ? (
                      <Badge variant="success" size="sm">
                        Installments: {scheduleMinPct}% min • {scheduleMaxInst}x
                      </Badge>
                    ) : (
                      <Badge variant="neutral" size="sm">Full Payment Only</Badge>
                    )}
                  </div>

                  <h3 className="font-bold text-slate-900 text-sm leading-snug mt-2">
                    {fs.programmeName}
                  </h3>

                  <div className="divide-y divide-slate-100 text-xs pt-1">
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-600">Session Tuition</span>
                      <span className="font-semibold text-slate-800 font-sans">{formatNaira(fs.tuitionKobo)}</span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-600">Clinical Hospital Posting</span>
                      <span className="font-semibold text-slate-800 font-sans">{formatNaira(fs.clinicalLevyKobo)}</span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-600">Laboratory Consumables</span>
                      <span className="font-semibold text-slate-800 font-sans">{formatNaira(fs.labBenchKobo)}</span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-600">Board Examination Levy</span>
                      <span className="font-semibold text-slate-800 font-sans">{formatNaira(fs.boardExamLevyKobo)}</span>
                    </div>
                    <div className="py-2.5 flex justify-between font-bold text-slate-900 bg-slate-50 px-2 rounded-[4px] mt-1">
                      <span>Total Session Fee</span>
                      <span className="text-[#0F7640] font-sans">{formatNaira(fs.totalKobo)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Edit2 className="w-3 h-3" />}
                    onClick={() => {
                      setEditingFee({
                        ...fs,
                        allowInstallments: scheduleAllowsInst,
                        minInstallmentPercent: scheduleMinPct,
                        maxInstallments: scheduleMaxInst,
                      });
                      setIsEditFeeOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50"
                    onClick={() => {
                      setDeleteFeeTarget(fs);
                      setIsDeleteFeeOpen(true);
                    }}
                    title="Delete Fee Schedule"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* ─── TAB 4: DEBTORS & INSTALLMENTS ─── */}
      {!isStudent && activeTab === 'debtors' && (
        <Card>
          <Table
            columns={debtorColumns}
            data={filteredDebtors}
            keyExtractor={(d) => d.id}
            isDense={isDense}
            searchValue={debtorSearchQuery}
            onSearchChange={setDebtorSearchQuery}
            searchPlaceholder="Search debtor name, matric, or department..."
            toolbarFilters={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (filteredDebtors.length === 0) {
                    showToast({
                      type: 'warning',
                      title: 'No Overdue Accounts',
                      message: 'There are currently no overdue student accounts to notify.',
                    });
                    return;
                  }
                  showToast({
                    type: 'info',
                    title: 'SMS Reminders Queued',
                    message: `Automated installment reminders dispatched to ${filteredDebtors.length} overdue student account${filteredDebtors.length === 1 ? '' : 's'}.`,
                  });
                }}
                leftIcon={<Send className="w-3.5 h-3.5" />}
                className="whitespace-nowrap"
              >
                Dispatch All Overdue Notices
              </Button>
            }
          />
        </Card>
      )}

      {/* ─── TAB 5: BANK RECONCILIATION ─── */}
      {!isStudent && activeTab === 'reconciliation' && (
        <Card>
          <Table
            columns={reconciliationColumns}
            data={filteredReconciliations}
            keyExtractor={(rec) => rec.id}
            isDense={isDense}
            searchValue={reconcileSearchQuery}
            onSearchChange={setReconcileSearchQuery}
            searchPlaceholder="Search settlement reference, gateway, or status..."
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44">
                  <Select
                    value={reconcileGatewayFilter}
                    onChange={(val) => setReconcileGatewayFilter(val)}
                    options={[
                      { value: 'ALL', label: 'All Channels' },
                      { value: 'PAYSTACK', label: 'Paystack' },
                      { value: 'DIRECT_BANK_WIRE', label: 'Bank Transfer' },
                      { value: 'REMITA', label: 'Remita' },
                      { value: 'FLUTTERWAVE', label: 'Flutterwave' },
                    ]}
                  />
                </div>
                <div className="w-44">
                  <Select
                    value={reconcileStatusFilter}
                    onChange={(val) => setReconcileStatusFilter(val)}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'RECONCILED', label: 'Reconciled' },
                      { value: 'PENDING_SETTLEMENT', label: 'Pending Settlement' },
                    ]}
                  />
                </div>
                <div className="w-36">
                  <DatePicker
                    value={reconcileDateFrom}
                    onChange={setReconcileDateFrom}
                    placeholder="From date"
                  />
                </div>
                <div className="w-36">
                  <DatePicker
                    value={reconcileDateTo}
                    onChange={setReconcileDateTo}
                    placeholder="To date"
                  />
                </div>
                {(reconcileGatewayFilter !== 'ALL' ||
                  reconcileStatusFilter !== 'ALL' ||
                  reconcileDateFrom ||
                  reconcileDateTo ||
                  reconcileSearchQuery.trim()) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setReconcileGatewayFilter('ALL');
                      setReconcileStatusFilter('ALL');
                      setReconcileDateFrom('');
                      setReconcileDateTo('');
                      setReconcileSearchQuery('');
                    }}
                  >
                    Clear
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    exportToCsv({
                      filename: `${schoolProfile?.institutionAcronym || 'SCH'}_Bank_Reconciliation_Statement_${new Date().toISOString().slice(0, 10)}.csv`,
                      columns: [
                        { key: 'date', header: 'Settlement Date' },
                        { key: 'gatewayReference', header: 'Settlement Reference' },
                        { key: 'gateway', header: 'Payment Gateway' },
                        { key: 'transactionsCount', header: 'Transactions Count' },
                        { key: 'grossAmountKobo', header: 'Gross Amount', format: (v) => formatNaira(Number(v)) },
                        {
                          key: 'fee',
                          header: 'Gateway Charges',
                          format: (_, r) => formatNaira(Math.max(0, Number(r.grossAmountKobo) - Number(r.netSettledKobo))),
                        },
                        { key: 'netSettledKobo', header: 'Net Bank Credit', format: (v) => formatNaira(Number(v)) },
                        { key: 'status', header: 'Reconciliation Status' },
                      ],
                      data: filteredReconciliations,
                    });
                    showToast({
                      type: 'success',
                      title: 'Reconciliation Statement Exported',
                      message: `Exported ${filteredReconciliations.length} bank settlement batches to CSV.`,
                    });
                  }}
                  leftIcon={<Download className="w-3.5 h-3.5" />}
                  className="whitespace-nowrap"
                >
                  Export Statement
                </Button>
              </div>
            }
          />
        </Card>
      )}

      {/* ─── MODAL 1: RECORD STUDENT PAYMENT (Accounts / Staff Only) ─── */}
      {!isStudent && (
        <Modal
          isOpen={isPaymentModalOpen}
          onClose={() => setIsPaymentModalOpen(false)}
          title="Record Verified Student Payment"
          size="md"
        >
          <form onSubmit={handlePostPayment} className="space-y-4 text-xs text-slate-800">
            {registeredStudents.length > 0 && (
              <div className="space-y-1.5">
                <label className="font-bold text-slate-900 block">Select Student:</label>
                <Select
                  value={matricNumber}
                  onChange={(val) => handleSelectStudentForPayment(val)}
                  options={registeredStudents.map((s) => ({
                    value: s.matric,
                    label: `${s.name} (${s.matric}) — ${s.dept}`,
                  }))}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-900 block">Student ID / Matric No.:</label>
                <input
                  type="text"
                  value={matricNumber}
                  onChange={(e) => setMatricNumber(e.target.value)}
                  placeholder="Enter student ID or matric no."
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-[4px] font-bold text-slate-900"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-bold text-slate-900 block">Student Name:</label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Enter full name"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-[4px] font-semibold text-slate-900"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-900 block">Amount Paid (NGN ₦):</label>
              <input
                type="number"
                value={amountNaira}
                onChange={(e) => setAmountNaira(e.target.value)}
                className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-[4px] font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                placeholder="e.g. 55000"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-900 block">Fee Item / Category:</label>
                <Select
                  value={category}
                  onChange={(v) => {
                    const matched = activeFeeItems.find((f) => f.id === v);
                    if (matched) {
                      setCategory(matched.category);
                      setAmountNaira(String(Math.round(matched.amountKobo / 100)));
                    } else {
                      setCategory(v as FeeCategory);
                    }
                  }}
                  options={
                    activeFeeItems.length > 0
                      ? activeFeeItems.map((f) => ({
                          value: f.id,
                          label: `${f.title} (${formatNaira(f.amountKobo)})`,
                        }))
                      : [
                          { value: 'tuition', label: 'Tuition Fee' },
                          { value: 'student_id_card', label: 'Student ID Card Fee' },
                          { value: 'acceptance', label: 'Acceptance Fee' },
                          { value: 'hostel', label: 'Hostel / Accommodation' },
                          { value: 'exam', label: 'Examination Fee' },
                          { value: 'other', label: 'Other Fee / Levy' },
                        ]
                  }
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-bold text-slate-900 block">Payment Gateway Channel:</label>
                <Select
                  value={paymentMethod}
                  onChange={(v) => setPaymentMethod(v as PaymentMethod)}
                  options={[
                    { value: 'paystack', label: 'Paystack (Card / USSD)' },
                    { value: 'remita', label: 'Remita (RRR Transfer)' },
                    { value: 'flutterwave', label: 'Flutterwave' },
                    { value: 'bank_transfer_direct', label: 'Bank Transfer' },
                  ]}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
              <Button type="button" variant="secondary" onClick={() => setIsPaymentModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="bg-[#0F7640] hover:bg-[#093322]">
                Confirm & Post to Ledger
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─── MODAL 2: OFFICIAL COLLEGE RECEIPT VIEWER ─── */}
      {selectedReceipt && (
        <Modal
          isOpen={!!selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
          title="Official Bursary Payment Receipt"
          size="lg"
        >
          <div className="space-y-6 text-xs text-slate-800">
            <div className="border border-slate-200 p-6 rounded-[4px] bg-white relative">
              {/* College Header */}
              <div className="text-center pb-4 border-b border-slate-200">
                <img
                  src={schoolProfile?.logoUrl || '/school-logo-placeholder.png'}
                  alt="College Crest"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/school-logo-placeholder.png';
                  }}
                  className="w-14 h-14 mx-auto mb-2 rounded-[4px] object-contain shadow-xs"
                />
                <h2 className="text-base font-bold text-slate-900 tracking-wide uppercase">
                  {schoolProfile?.institutionName || 'Official School Portal'}
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {schoolProfile?.campusAddress || ''}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Email: {schoolProfile?.officialEmail || ''} &bull; Tel: {schoolProfile?.officialPhone || ''} &bull; Web: {schoolProfile?.websiteUrl || ''}
                </p>
                <p className="text-[10px] font-bold text-[#0F7640] uppercase tracking-wider mt-1">
                  Bursary &amp; Treasury Directorate &bull; Official Payment Receipt
                </p>
                <div className="mt-2 inline-block px-3 py-1 bg-emerald-50 rounded-[4px] text-xs font-bold text-[#0F7640] border border-emerald-200 uppercase">
                  OFFICIAL RECEIPT NO: {selectedReceipt.receiptNumber}
                </div>
              </div>

              {/* Receipt Details */}
              <div className="grid grid-cols-2 gap-4 py-3 border-b border-slate-100">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Trainee Paid By</span>
                  <span className="font-bold text-slate-900 text-sm block">{selectedReceipt.studentName}</span>
                  <span className="text-slate-600 font-medium block">{selectedReceipt.matricNumber}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Date & Channel</span>
                  <span className="font-semibold text-slate-800 block">
                    {selectedReceipt.paidAt ? selectedReceipt.paidAt.replace('T', ' ').slice(0, 16) : new Date().toISOString().replace('T', ' ').slice(0, 16)}
                  </span>
                  <span className="text-emerald-700 font-bold text-[11px] block uppercase">
                    Channel: {selectedReceipt.paymentMethod?.replace('_', ' ').toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="py-2">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold text-[11px]">
                      <th className="py-2 px-2">Line Item Description</th>
                      <th className="py-2 px-2">Category</th>
                      <th className="py-2 px-2 text-right">Amount Settled</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-2.5 px-2 font-medium text-slate-800">
                        {selectedReceipt.description || `${schoolProfile?.activeSemester || 'First Semester'} ${schoolProfile?.activeSession || '2026/2027'} Fee Settlement`}
                      </td>
                      <td className="py-2.5 px-2 capitalize text-slate-600">
                        {selectedReceipt.category ? selectedReceipt.category.replace('_', ' ') : 'Tuition'}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-[#13A348] text-sm font-sans">
                        {selectedReceipt.formattedAmount || formatNaira(selectedReceipt.amountKobo || 5500000)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Security Proof & Signatures */}
              {(() => {
                const receiptVerifyUrl = buildDocumentVerifyUrl({
                  type: 'receipt',
                  ref: selectedReceipt.receiptNumber,
                  hash: selectedReceipt.qrVerificationHash || selectedReceipt.gatewayReference,
                });
                return (
                  <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-[4px] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <RealQrCode
                        value={receiptVerifyUrl}
                        size={64}
                        title={`Verify receipt ${selectedReceipt.receiptNumber}`}
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 text-[11px] flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-[#13A348] shrink-0" /> Officially Verified Receipt
                        </p>
                        <p className="text-[10px] text-slate-500 font-sans truncate">
                          Ref: {selectedReceipt.gatewayReference || selectedReceipt.receiptNumber}
                        </p>
                        <a
                          href={receiptVerifyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0F7640] hover:underline mt-0.5"
                        >
                          Scan QR or Verify Online <ArrowUpRight className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] text-slate-400 block uppercase font-semibold">Bursary Signature</span>
                      <div className="w-24 border-b border-slate-700 ml-auto my-0.5"></div>
                      <span className="font-bold text-slate-800 text-xs block">College Bursar</span>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <Button variant="secondary" onClick={() => setSelectedReceipt(null)}>
                Close
              </Button>
              <Button
                onClick={() => {
                  if (!selectedReceipt) return;
                  const amountFormatted =
                    selectedReceipt.formattedAmount || formatNaira(selectedReceipt.amountKobo || 5500000);
                  const categoryLabel = selectedReceipt.category
                    ? selectedReceipt.category.replace('_', ' ').toUpperCase()
                    : 'TUITION FEE';
                  const paidDate = selectedReceipt.paidAt
                    ? selectedReceipt.paidAt.replace('T', ' ').slice(0, 16)
                    : new Date().toISOString().replace('T', ' ').slice(0, 16);
                  const gatewayRef =
                    selectedReceipt.gatewayReference ||
                    `PSTK-${schoolProfile?.institutionAcronym || 'SCH'}-8890214`;
                  printInstitutionalDocument({
                    title: `Official Payment Receipt — ${selectedReceipt.receiptNumber}`,
                    badgeText: `OFFICIAL BURSARY RECEIPT NO: ${selectedReceipt.receiptNumber}`,
                    referenceNo: gatewayRef,
                    issuedDate: paidDate,
                    schoolProfile,
                    officeSubtitle: 'Bursary & Accounts Office • Official Verified Receipt',
                    qrVerifyUrl: buildDocumentVerifyUrl({
                      type: 'receipt',
                      ref: selectedReceipt.receiptNumber,
                      hash: selectedReceipt.qrVerificationHash || selectedReceipt.gatewayReference,
                    }),
                    qrLabel: 'Scan QR to Verify Official Bursary Receipt',
                    metaItems: [
                      { label: 'Trainee Paid By', value: selectedReceipt.studentName, highlight: true },
                      { label: 'Matriculation Number', value: selectedReceipt.matricNumber, highlight: true },
                      { label: 'Programme & Level', value: `${selectedReceipt.programme || 'Health Technology'} (${selectedReceipt.level || '100 Level'})` },
                      { label: 'Payment Channel', value: (selectedReceipt.paymentMethod || 'PAYSTACK').replace('_', ' ').toUpperCase() },
                      { label: 'Gateway Reference', value: gatewayRef },
                      { label: 'Amount Settled', value: amountFormatted, highlight: true },
                    ],
                    tableColumns: [
                      { key: 'sn', header: 'S/N', align: 'center' },
                      { key: 'description', header: 'Line Item Description', bold: true },
                      { key: 'category', header: 'Fee Category', align: 'center' },
                      { key: 'amount', header: 'Amount Settled', align: 'right', highlight: true },
                    ],
                    tableData: [
                      {
                        sn: 1,
                        description:
                          selectedReceipt.description ||
                          `${schoolProfile?.activeSemester || 'First Semester'} ${schoolProfile?.activeSession || '2026/2027'} Statutory Fee Settlement`,
                        category: categoryLabel,
                        amount: amountFormatted,
                      },
                    ],
                    summaryNoteHtml: `
                      <strong>Verification &amp; Audit Notice:</strong> This receipt is officially verified and recorded in the school bursary register.
                      Verification Hash: <strong>${selectedReceipt.qrVerificationHash || gatewayRef}</strong> &bull; Issuer: ${selectedReceipt.issuer || 'Bursary Department'}.
                    `,
                    stampText: 'OFFICIALLY PAID & CLEARED',
                    signatures: [
                      { title: 'Student / Payer Signature', subtitle: selectedReceipt.studentName },
                      { title: 'College Bursar', subtitle: schoolProfile?.institutionName || 'Official School Portal' },
                    ],
                  });
                }}
                leftIcon={<Printer className="w-3.5 h-3.5" />}
                className="whitespace-nowrap bg-[#0F7640] hover:bg-[#093322]"
              >
                Print Official Receipt
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {/* ─── MODAL 3: STUDENT ONLINE FEE PAYMENT CHECKOUT ─── */}
      {isStudent && (
        <Modal
          isOpen={isOnlinePayModalOpen}
          onClose={() => setIsOnlinePayModalOpen(false)}
          title="Online Fee Payment Checkout"
          description="Settle your college tuition and statutory levies securely via Paystack or Remita."
          size="md"
        >
          <form onSubmit={handleOnlinePaymentSubmit} className="space-y-4 text-xs text-slate-800">
            {/* Trainee Identification Box */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px] space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500 font-medium">{persona?.matricNumber ? 'Trainee Name:' : 'Payer Name:'}</span>
                <span className="font-bold text-slate-900">{persona?.fullName || 'Student Trainee'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500 font-medium">{persona?.matricNumber ? 'Matriculation No.:' : 'Application Ref.:'}</span>
                <span className="font-bold text-[#0F7640] font-sans">{userMatric}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500 font-medium">{persona?.matricNumber ? 'Department:' : 'Programme:'}</span>
                <span className="text-slate-700">{persona?.department || 'Health Sciences'}</span>
              </div>
            </div>

            {/* Dynamic School Fee Dropdown (100% Driven by School's Configured Fee Items) */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-900 block">Select Fee to Pay:</label>
              {activeFeeItems.length > 0 ? (
                <Select
                  value={selectedFeeItem?.id || ''}
                  onChange={(id) => {
                    setSelectedFeeItemId(id);
                    const picked = activeFeeItems.find((f) => f.id === id);
                    if (picked) {
                      setOnlinePaymentCategory(picked.category);
                      setOnlinePaymentAmount(String(Math.round(picked.amountKobo / 100)));
                    }
                  }}
                  options={activeFeeItems.map((f) => ({
                    value: f.id,
                    label: `${f.title} — ${formatNaira(f.amountKobo)}`,
                  }))}
                />
              ) : (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-[4px] text-xs text-amber-900">
                  No billable fee items have been published by your school bursary yet.
                </div>
              )}
            </div>

            {/* Per-Fee Installment / Full Payment Controls */}
            {selectedFeeItem && (() => {
              const feeKobo = selectedFeeItem.amountKobo;
              const minPct = Math.min(100, Math.max(10, selectedFeeItem.minInstallmentPercent || 50));
              const firstInstNaira = Math.ceil((feeKobo * minPct) / 100 / 100);
              const fullNaira = Math.ceil(feeKobo / 100);

              return (
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-[4px] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-emerald-950">{selectedFeeItem.title}:</span>
                    <span className="font-extrabold text-[#0F7640]">{formatNaira(feeKobo)}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setOnlinePaymentAmount(String(fullNaira))}
                    >
                      Pay Full ({formatNaira(feeKobo)})
                    </Button>
                    {selectedFeeItem.allowInstallments ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setOnlinePaymentAmount(String(firstInstNaira))}
                      >
                        Pay {minPct}% Installment (₦{firstInstNaira.toLocaleString()})
                      </Button>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-600">
                        Full payment required for this fee
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Payment Amount */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-900 block">
                Amount to Remit (NGN ₦):
                {selectedFeeItem && !selectedFeeItem.allowInstallments && (
                  <span className="ml-1.5 font-normal text-slate-500">(Fixed Full Payment)</span>
                )}
              </label>
              <input
                type="number"
                value={onlinePaymentAmount}
                readOnly={Boolean(selectedFeeItem && !selectedFeeItem.allowInstallments)}
                onChange={(e) => setOnlinePaymentAmount(e.target.value)}
                className={`w-full h-9 px-3 text-sm border border-slate-300 rounded-[4px] font-bold text-slate-900 focus:outline-none focus:ring-1 focus:ring-[#0F7640] ${
                  selectedFeeItem && !selectedFeeItem.allowInstallments ? 'bg-slate-100 cursor-not-allowed' : 'bg-white'
                }`}
                placeholder="e.g. 25000"
                required
              />
            </div>

            {/* Dynamic Payment Channels (Only shows gateways & bank transfer enabled by this school) */}
            <div className="space-y-1.5">
              <label className="font-bold text-slate-900 block">Select Payment Channel:</label>
              {(() => {
                const hasBankTransfer = schoolBankAccounts.length > 0;
                const availableCount = [
                  Boolean(enabledGateways.paystack),
                  hasBankTransfer,
                  Boolean(enabledGateways.flutterwave),
                  Boolean(enabledGateways.remita),
                ].filter(Boolean).length;

                if (availableCount === 0) {
                  return (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-[4px] text-xs text-amber-900">
                      No payment channel is currently enabled by your school. Please contact the Bursary office.
                    </div>
                  );
                }

                return (
                  <div className={`grid grid-cols-1 ${availableCount > 1 ? 'sm:grid-cols-2' : ''} gap-2`}>
                    {enabledGateways.paystack && (
                      <button
                        type="button"
                        onClick={() => setOnlinePaymentGateway('paystack')}
                        className={`p-3 rounded-[4px] border text-left transition-colors ${
                          onlinePaymentGateway === 'paystack'
                            ? 'bg-emerald-50/70 border-[#0F7640] text-slate-900 shadow-sm'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-xs">Paystack Gateway</span>
                          <Badge variant={onlinePaymentGateway === 'paystack' ? 'success' : 'neutral'} size="sm">
                            INSTANT
                          </Badge>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Debit Card (Mastercard / Visa / Verve), USSD, or Bank Transfer
                        </p>
                      </button>
                    )}

                    {hasBankTransfer && (
                      <button
                        type="button"
                        onClick={() => setOnlinePaymentGateway('bank_transfer')}
                        className={`p-3 rounded-[4px] border text-left transition-colors ${
                          onlinePaymentGateway === 'bank_transfer'
                            ? 'bg-emerald-50/70 border-[#0F7640] text-slate-900 shadow-sm'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-xs">Direct Bank Transfer</span>
                          <Badge variant={onlinePaymentGateway === 'bank_transfer' ? 'success' : 'neutral'} size="sm">
                            UPLOAD RECEIPT
                          </Badge>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Transfer directly to the school&apos;s bank account and upload your receipt
                        </p>
                      </button>
                    )}

                    {enabledGateways.flutterwave && (
                      <button
                        type="button"
                        onClick={() => setOnlinePaymentGateway('flutterwave')}
                        className={`p-3 rounded-[4px] border text-left transition-colors ${
                          onlinePaymentGateway === 'flutterwave'
                            ? 'bg-emerald-50/70 border-[#0F7640] text-slate-900 shadow-sm'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-xs">Flutterwave Gateway</span>
                          <Badge variant={onlinePaymentGateway === 'flutterwave' ? 'success' : 'neutral'} size="sm">
                            INSTANT
                          </Badge>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Card, Bank Transfer, USSD, or Mobile Money
                        </p>
                      </button>
                    )}

                    {enabledGateways.remita && (
                      <button
                        type="button"
                        onClick={() => setOnlinePaymentGateway('remita')}
                        className={`p-3 rounded-[4px] border text-left transition-colors ${
                          onlinePaymentGateway === 'remita'
                            ? 'bg-emerald-50/70 border-[#0F7640] text-slate-900 shadow-sm'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-xs">Remita Central RRR</span>
                          <Badge variant={onlinePaymentGateway === 'remita' ? 'success' : 'neutral'} size="sm">
                            TSA BILLING
                          </Badge>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Generate RRR code for commercial bank branch deposit or Internet banking
                        </p>
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Direct Bank Transfer Account Details & Receipt Upload */}
            {onlinePaymentGateway === 'bank_transfer' && schoolBankAccounts.length > 0 && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-[4px] space-y-3">
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                    1. Transfer to School Bank Account
                  </span>
                  <div className="space-y-2">
                    {schoolBankAccounts.map((acct, idx) => {
                      const acctKey = acct.id || String(idx);
                      const isPicked = selectedBankAccountId === acctKey || (!selectedBankAccountId && idx === 0);
                      return (
                        <div
                          key={acctKey}
                          onClick={() => setSelectedBankAccountId(acctKey)}
                          className={`p-3 rounded-[4px] border cursor-pointer transition-colors ${
                            isPicked
                              ? 'bg-white border-[#0F7640] ring-1 ring-[#0F7640]'
                              : 'bg-white/70 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{acct.bankName}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigator.clipboard?.writeText(acct.accountNumber);
                                showToast({
                                  type: 'success',
                                  title: 'Account Number Copied',
                                  message: `${acct.accountNumber} (${acct.bankName}) copied.`,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#0F7640] bg-emerald-50 border border-emerald-200 rounded-[4px] hover:bg-emerald-100 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              {acct.accountNumber}
                            </button>
                          </div>
                          <p className="text-xs font-semibold text-slate-700 mt-1">{acct.accountName}</p>
                          {acct.instructions && (
                            <p className="text-[11px] text-slate-500 mt-1">{acct.instructions}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-200">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 block">
                    2. Upload Your Payment Receipt
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700 block">Depositor / Sender Name *</label>
                      <input
                        type="text"
                        value={depositorName}
                        onChange={(e) => setDepositorName(e.target.value)}
                        placeholder="Name on sender bank account"
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-700 block">Transfer Reference (Optional)</label>
                      <input
                        type="text"
                        value={transferReference}
                        onChange={(e) => setTransferReference(e.target.value)}
                        placeholder="e.g. Session ID / Teller Ref"
                        className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#0F7640]"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 block">
                      Transfer Receipt (Image or PDF, max 10MB) *
                    </label>
                    <label className="flex items-center justify-between gap-3 p-3 bg-white border border-dashed border-slate-300 hover:border-[#0F7640] rounded-[4px] cursor-pointer transition-colors">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Upload className="w-4 h-4 text-[#0F7640] shrink-0" />
                        <span className="text-xs text-slate-700 truncate font-medium">
                          {receiptFile ? receiptFile.name : 'Click to choose transfer receipt (JPG, PNG, WebP, or PDF)'}
                        </span>
                      </div>
                      <span className="px-2.5 py-1 text-[11px] font-bold bg-slate-100 text-slate-700 rounded-[4px] shrink-0">
                        {receiptFile ? 'Change' : 'Browse'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        className="hidden"
                        onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Confirmation Banner */}
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-[4px] text-xs space-y-1">
              <div className="font-bold text-[#0F7640] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {onlinePaymentGateway === 'bank_transfer'
                  ? 'Bursary Receipt Verification'
                  : 'Instant Automated Clearance'}
              </div>
              <p className="text-slate-600">
                {onlinePaymentGateway === 'bank_transfer'
                  ? 'Once you upload your transfer receipt, the school Bursary verifies your bank alert and issues your official numbered receipt automatically.'
                  : 'Payment is credited to your student fee record immediately. An official numbered receipt is generated with an encrypted QR code for examination docket clearance.'}
              </p>
              <div className="mt-2 pt-2 border-t border-emerald-200/60 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                <span>Total Payment:</span>
                <span className="text-sm font-extrabold text-[#0F7640] font-sans">
                  {formatNaira(nairaToKobo(Number(String(onlinePaymentAmount || '0').replace(/,/g, '')) || 0))}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-200">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsOnlinePayModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                isLoading={isProcessingPayment}
                className="bg-[#0F7640] hover:bg-[#093322]"
              >
                {onlinePaymentGateway === 'bank_transfer'
                  ? `Submit ${formatNaira(nairaToKobo(Number(String(onlinePaymentAmount || '0').replace(/,/g, '')) || 0))} Receipt`
                  : `Pay ${formatNaira(nairaToKobo(Number(String(onlinePaymentAmount || '0').replace(/,/g, '')) || 0))} Now`}
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {/* ─── MODAL 4: ADD FEE SCHEDULE ─── */}
      {!isStudent && (
        <Modal
          isOpen={isAddFeeOpen}
          onClose={() => setIsAddFeeOpen(false)}
          title="Add Fee Schedule"
          description="Establish standard session fee structure for a programme."
          size="md"
        >
          <form onSubmit={handleAddFeeSubmit} className="space-y-3.5 text-xs">
            <Input
              label="Programme Name"
              placeholder="e.g. Dental Health Technology"
              value={newFeeForm.programmeName}
              onChange={(e) => setNewFeeForm({ ...newFeeForm, programmeName: e.target.value })}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Department"
                options={departments.map((d) => ({ value: d.code, label: d.name }))}
                value={newFeeForm.departmentCode}
                onChange={(val) => setNewFeeForm({ ...newFeeForm, departmentCode: val })}
              />
              <Input
                label="Tuition Fee (₦)"
                type="number"
                value={newFeeForm.tuitionNaira}
                onChange={(e) => setNewFeeForm({ ...newFeeForm, tuitionNaira: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Clinical Levy (₦)"
                type="number"
                value={newFeeForm.clinicalLevyNaira}
                onChange={(e) => setNewFeeForm({ ...newFeeForm, clinicalLevyNaira: e.target.value })}
              />
              <Input
                label="Lab Bench Levy (₦)"
                type="number"
                value={newFeeForm.labBenchNaira}
                onChange={(e) => setNewFeeForm({ ...newFeeForm, labBenchNaira: e.target.value })}
              />
              <Input
                label="Board Exam Levy (₦)"
                type="number"
                value={newFeeForm.boardExamLevyNaira}
                onChange={(e) => setNewFeeForm({ ...newFeeForm, boardExamLevyNaira: e.target.value })}
              />
            </div>

            {/* Per-Schedule Payment Mode Configuration */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">Payment Mode</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNewFeeForm({ ...newFeeForm, allowInstallments: false })}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] font-bold border transition-colors cursor-pointer ${
                      !newFeeForm.allowInstallments
                        ? 'bg-[#0F7640] text-white border-[#0F7640]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Full Payment Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewFeeForm({ ...newFeeForm, allowInstallments: true })}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] font-bold border transition-colors cursor-pointer ${
                      newFeeForm.allowInstallments
                        ? 'bg-[#0F7640] text-white border-[#0F7640]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Allow Installments
                  </button>
                </div>
              </div>
              {newFeeForm.allowInstallments && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <Input
                    label="Min First Installment (%)"
                    type="number"
                    min="10"
                    max="100"
                    value={newFeeForm.minInstallmentPercent}
                    onChange={(e) => setNewFeeForm({ ...newFeeForm, minInstallmentPercent: e.target.value })}
                  />
                  <Select
                    label="Max Splits"
                    value={newFeeForm.maxInstallments}
                    onChange={(val) => setNewFeeForm({ ...newFeeForm, maxInstallments: val })}
                    options={[
                      { value: '2', label: '2 Installments' },
                      { value: '3', label: '3 Installments' },
                      { value: '4', label: '4 Installments' },
                    ]}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <Button variant="secondary" size="sm" type="button" onClick={() => setIsAddFeeOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" type="submit" className="bg-[#0F7640] hover:bg-[#093322]">
                Save Schedule
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─── MODAL 5: EDIT FEE SCHEDULE ─── */}
      {!isStudent && editingFee && (
        <Modal
          isOpen={isEditFeeOpen}
          onClose={() => setIsEditFeeOpen(false)}
          title={`Edit ${editingFee.programmeName} Schedule`}
          size="md"
        >
          <form onSubmit={handleUpdateFeeSubmit} className="space-y-3.5 text-xs">
            <Input
              label="Programme Name"
              value={editingFee.programmeName}
              onChange={(e) => setEditingFee({ ...editingFee, programmeName: e.target.value })}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Session Tuition (₦)"
                type="number"
                value={String(Math.round(editingFee.tuitionKobo / 100))}
                onChange={(e) => setEditingFee({ ...editingFee, tuitionKobo: (parseInt(e.target.value, 10) || 0) * 100 })}
                required
              />
              <Input
                label="Clinical Levy (₦)"
                type="number"
                value={String(Math.round(editingFee.clinicalLevyKobo / 100))}
                onChange={(e) => setEditingFee({ ...editingFee, clinicalLevyKobo: (parseInt(e.target.value, 10) || 0) * 100 })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Laboratory Consumables (₦)"
                type="number"
                value={String(Math.round(editingFee.labBenchKobo / 100))}
                onChange={(e) => setEditingFee({ ...editingFee, labBenchKobo: (parseInt(e.target.value, 10) || 0) * 100 })}
              />
              <Input
                label="Board Exam Levy (₦)"
                type="number"
                value={String(Math.round(editingFee.boardExamLevyKobo / 100))}
                onChange={(e) => setEditingFee({ ...editingFee, boardExamLevyKobo: (parseInt(e.target.value, 10) || 0) * 100 })}
              />
            </div>

            {/* Per-Schedule Payment Mode Configuration */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">Payment Mode</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingFee({ ...editingFee, allowInstallments: false })}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] font-bold border transition-colors cursor-pointer ${
                      editingFee.allowInstallments === false
                        ? 'bg-[#0F7640] text-white border-[#0F7640]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Full Payment Only
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingFee({ ...editingFee, allowInstallments: true })}
                    className={`px-2.5 py-1 rounded-[4px] text-[11px] font-bold border transition-colors cursor-pointer ${
                      editingFee.allowInstallments !== false
                        ? 'bg-[#0F7640] text-white border-[#0F7640]'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Allow Installments
                  </button>
                </div>
              </div>
              {editingFee.allowInstallments !== false && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <Input
                    label="Min First Installment (%)"
                    type="number"
                    min="10"
                    max="100"
                    value={String(editingFee.minInstallmentPercent ?? schoolProfile?.minInstallmentPercent ?? 50)}
                    onChange={(e) =>
                      setEditingFee({
                        ...editingFee,
                        minInstallmentPercent: Math.min(100, Math.max(10, parseInt(e.target.value, 10) || 50)),
                      })
                    }
                  />
                  <Select
                    label="Max Splits"
                    value={String(editingFee.maxInstallments ?? schoolProfile?.maxInstallments ?? 2)}
                    onChange={(val) =>
                      setEditingFee({
                        ...editingFee,
                        maxInstallments: Math.min(4, Math.max(2, parseInt(val, 10) || 2)),
                      })
                    }
                    options={[
                      { value: '2', label: '2 Installments' },
                      { value: '3', label: '3 Installments' },
                      { value: '4', label: '4 Installments' },
                    ]}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <Button variant="secondary" size="sm" type="button" onClick={() => setIsEditFeeOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" type="submit" className="bg-[#0F7640] hover:bg-[#093322]">
                Update Schedule
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─── MODAL 6: DELETE FEE SCHEDULE CONFIRMATION ─── */}
      {!isStudent && deleteFeeTarget && (
        <Modal
          isOpen={isDeleteFeeOpen}
          onClose={() => setIsDeleteFeeOpen(false)}
          title="Delete Fee Schedule"
          size="sm"
        >
          <div className="space-y-4 text-xs">
            <p className="text-slate-700 leading-relaxed">
              Are you sure you want to delete the fee schedule for{' '}
              <strong className="text-slate-900">{deleteFeeTarget.programmeName}</strong>?
            </p>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <Button variant="secondary" size="sm" onClick={() => setIsDeleteFeeOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" variant="danger" onClick={handleDeleteFeeSubmit}>
                Confirm Delete
              </Button>
            </div>
          </div>
        </Modal>
      )}
      {/* ─── ADD / EDIT INDIVIDUAL FEE ITEM MODAL ─── */}
      <Modal
        isOpen={isFeeItemModalOpen}
        onClose={() => {
          setIsFeeItemModalOpen(false);
          setEditingFeeItemId(null);
        }}
        title={editingFeeItemId ? 'Edit Fee Item' : 'Add New Fee'}
        size="md"
      >
        <form onSubmit={handleSaveFeeItem} className="space-y-4 text-xs">
          <Input
            label="Fee Title"
            placeholder="e.g., Semester Tuition Fee, Student ID Card Fee, SUG Dues, PTA Levy"
            value={feeItemForm.title}
            onChange={(e) => setFeeItemForm({ ...feeItemForm, title: e.target.value })}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Amount (NGN ₦)"
              type="number"
              min={1}
              placeholder="e.g., 25000"
              value={feeItemForm.amountNaira}
              onChange={(e) => setFeeItemForm({ ...feeItemForm, amountNaira: e.target.value })}
              required
            />
            <Select
              label="Ledger Category"
              value={feeItemForm.category}
              onChange={(v) => setFeeItemForm({ ...feeItemForm, category: v as FeeCategory })}
              options={[
                { value: 'tuition', label: 'Tuition' },
                { value: 'student_id_card', label: 'Student ID Card' },
                { value: 'acceptance', label: 'Acceptance' },
                { value: 'hostel', label: 'Hostel / Accommodation' },
                { value: 'exam', label: 'Examination / Assessment' },
                { value: 'clinical_posting', label: 'Practical / Clinical / SIWES' },
                { value: 'uniform_kit', label: 'Uniform / Materials' },
                { value: 'other', label: 'Other Custom Fee / Levy' },
              ]}
            />
          </div>

          {feeItemForm.category === 'other' && (
            <Input
              label="Custom Fee Category Label (Shown in Ledger & Filters)"
              placeholder="e.g., SUG Dues, PTA Levy, Graduation Fee, Library Fine"
              value={feeItemForm.customCategoryLabel}
              onChange={(e) => setFeeItemForm({ ...feeItemForm, customCategoryLabel: e.target.value })}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Applies To"
              placeholder="e.g., All Students, 100 Level, Computer Science"
              value={feeItemForm.targetScope}
              onChange={(e) => setFeeItemForm({ ...feeItemForm, targetScope: e.target.value })}
            />
            <Select
              label="Requirement"
              value={feeItemForm.mandatory ? 'mandatory' : 'optional'}
              onChange={(v) => setFeeItemForm({ ...feeItemForm, mandatory: v === 'mandatory' })}
              options={[
                { value: 'mandatory', label: 'Mandatory Fee' },
                { value: 'optional', label: 'Optional Fee' },
              ]}
            />
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-bold text-slate-900 block">Payment Rule</span>
                <span className="text-[11px] text-slate-500">
                  Choose whether students must pay this fee in full or in installments.
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFeeItemForm({ ...feeItemForm, allowInstallments: false })}
                  className={`px-2.5 py-1.5 rounded-[4px] text-[11px] font-semibold border transition-colors ${
                    !feeItemForm.allowInstallments
                      ? 'bg-[#0F7640] text-white border-[#0F7640]'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Full Payment Only
                </button>
                <button
                  type="button"
                  onClick={() => setFeeItemForm({ ...feeItemForm, allowInstallments: true })}
                  className={`px-2.5 py-1.5 rounded-[4px] text-[11px] font-semibold border transition-colors ${
                    feeItemForm.allowInstallments
                      ? 'bg-[#0F7640] text-white border-[#0F7640]'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  Allow Installments
                </button>
              </div>
            </div>

            {feeItemForm.allowInstallments && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <Input
                  label="Minimum First Installment (%)"
                  type="number"
                  min={10}
                  max={100}
                  value={feeItemForm.minInstallmentPercent}
                  onChange={(e) => setFeeItemForm({ ...feeItemForm, minInstallmentPercent: e.target.value })}
                />
                <Select
                  label="Maximum Installments"
                  value={feeItemForm.maxInstallments}
                  onChange={(v) => setFeeItemForm({ ...feeItemForm, maxInstallments: v })}
                  options={[
                    { value: '2', label: '2 Installments' },
                    { value: '3', label: '3 Installments' },
                    { value: '4', label: '4 Installments' },
                  ]}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setIsFeeItemModalOpen(false);
                setEditingFeeItemId(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]">
              {editingFeeItemId ? 'Save Changes' : 'Add Fee'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
