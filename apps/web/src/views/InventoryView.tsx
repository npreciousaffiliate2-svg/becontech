import React, { useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card,
  Button,
  Table,
  Badge,
  Tabs,
  Modal,
  Input,
  Select,
  useToast,
} from '@campusone/ui';
import {
  Package,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardList,
  Plus,
  Edit2,
  Trash2,
  Download,
  Printer,
  CheckCircle2,
  XCircle,
  Layers,
  Wallet,
} from 'lucide-react';
import { formatNaira, nairaToKobo } from '@campusone/contracts';
import { useApp } from '../context/AppContext.tsx';
import { useSharedRecords } from '../lib/sharedRecords.ts';
import { exportToCsv, printInstitutionalDocument } from '../utils/documentExport.ts';

export type InventoryCategory =
  | 'LAB_CONSUMABLES'
  | 'MEDICAL_EQUIPMENT'
  | 'IT_HARDWARE'
  | 'FURNITURE_FIXTURES'
  | 'STATIONERY_OFFICE'
  | 'HOSTEL_SUPPLIES'
  | 'FACILITY_MAINTENANCE';

export type InventoryCondition = 'GOOD' | 'FAIR' | 'UNDER_REPAIR' | 'DECOMMISSIONED';

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  quantity: number;
  reorderLevel: number;
  unitCostKobo: number;
  location: string;
  campusId?: string;
  campusName?: string;
  supplier?: string;
  condition: InventoryCondition;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  itemId: string;
  sku: string;
  itemName: string;
  type: 'STOCK_IN' | 'STOCK_OUT';
  quantity: number;
  balanceAfter: number;
  departmentName?: string;
  recipientOrSupplier: string;
  reference: string;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export interface InventoryRequisition {
  id: string;
  reqNumber: string;
  itemId: string;
  sku: string;
  itemName: string;
  quantityRequested: number;
  departmentName: string;
  requestedBy: string;
  purpose: string;
  status: 'PENDING' | 'APPROVED_ISSUED' | 'DECLINED';
  reviewedBy?: string;
  createdAt: string;
}

const CATEGORY_OPTIONS: { value: InventoryCategory; label: string }[] = [
  { value: 'LAB_CONSUMABLES', label: 'Lab Reagents & Consumables' },
  { value: 'MEDICAL_EQUIPMENT', label: 'Clinical & Medical Equipment' },
  { value: 'IT_HARDWARE', label: 'IT & Computer Hardware' },
  { value: 'FURNITURE_FIXTURES', label: 'Furniture & Classroom Fixtures' },
  { value: 'STATIONERY_OFFICE', label: 'Stationery & Exam Materials' },
  { value: 'HOSTEL_SUPPLIES', label: 'Hostel & Boarding Supplies' },
  { value: 'FACILITY_MAINTENANCE', label: 'Works & Facility Maintenance' },
];

const CATEGORY_LABEL: Record<InventoryCategory, string> = CATEGORY_OPTIONS.reduce(
  (acc, cur) => ({ ...acc, [cur.value]: cur.label }),
  {} as Record<InventoryCategory, string>
);

export const InventoryView: React.FC = () => {
  const { tab } = useParams<{ tab?: string }>();
  const navigate = useNavigate();
  const {
    isDense,
    session,
    persona,
    schoolProfile,
    departments,
    campuses,
    activeCampusId,
    recordAudit,
  } = useApp();
  const { showToast } = useToast();

  const validTabs = ['stock', 'movements', 'requisitions', 'reports'];
  const activeTab = tab && validTabs.includes(tab) ? tab : 'stock';
  const handleTabChange = (next: string) => navigate(`/inventory/${next}`);

  const [items, setItems] = useSharedRecords<InventoryItem>('inventory.items', []);
  const [movements, setMovements] = useSharedRecords<InventoryMovement>('inventory.movements', []);
  const [requisitions, setRequisitions] = useSharedRecords<InventoryRequisition>('inventory.requisitions', []);

  const canApprove = ['SADMIN', 'PROVOST', 'PROV', 'BUR', 'BURSAR', 'REG', 'REGISTRAR'].includes(
    String(session.activeRole || '').toUpperCase()
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [stockFilter, setStockFilter] = useState('ALL');
  const [movementSearch, setMovementSearch] = useState('');
  const [reqSearch, setReqSearch] = useState('');

  // Modals
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [itemForm, setItemForm] = useState({
    sku: '',
    name: '',
    category: 'LAB_CONSUMABLES' as InventoryCategory,
    unit: 'Units',
    quantity: '0',
    reorderLevel: '10',
    unitCostNaira: '0',
    location: '',
    campusId: '',
    supplier: '',
    condition: 'GOOD' as InventoryCondition,
  });

  const [movementModal, setMovementModal] = useState<{
    open: boolean;
    item: InventoryItem | null;
    type: 'STOCK_IN' | 'STOCK_OUT';
  }>({ open: false, item: null, type: 'STOCK_IN' });
  const [movementForm, setMovementForm] = useState({
    quantity: '1',
    departmentName: '',
    recipientOrSupplier: '',
    notes: '',
  });

  const [isReqModalOpen, setIsReqModalOpen] = useState(false);
  const [reqForm, setReqForm] = useState({
    itemId: '',
    quantityRequested: '1',
    departmentName: '',
    purpose: '',
  });

  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);

  // Campus-scoped items
  const scopedItems = useMemo(() => {
    if (activeCampusId === 'ALL' || campuses.length === 0) return items;
    const mainCampus = campuses.find((c) => c.isMain) || campuses[0];
    return items.filter((item) => {
      const cid = item.campusId || mainCampus?.id;
      return !cid || cid === activeCampusId;
    });
  }, [items, activeCampusId, campuses]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedItems.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (stockFilter === 'LOW' && !(item.quantity > 0 && item.quantity <= item.reorderLevel)) return false;
      if (stockFilter === 'OUT' && item.quantity > 0) return false;
      if (stockFilter === 'IN_STOCK' && item.quantity <= item.reorderLevel) return false;
      if (q) {
        const hay = `${item.sku} ${item.name} ${item.location} ${item.supplier || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedItems, searchQuery, categoryFilter, stockFilter]);

  const lowStockItems = useMemo(
    () => scopedItems.filter((i) => i.quantity <= i.reorderLevel),
    [scopedItems]
  );
  const totalValuationKobo = useMemo(
    () => scopedItems.reduce((sum, i) => sum + Number(i.quantity || 0) * Number(i.unitCostKobo || 0), 0),
    [scopedItems]
  );
  const pendingReqsCount = useMemo(
    () => requisitions.filter((r) => r.status === 'PENDING').length,
    [requisitions]
  );

  const openAddItem = () => {
    setEditingItem(null);
    const defaultCampus =
      activeCampusId !== 'ALL'
        ? campuses.find((c) => c.id === activeCampusId)
        : campuses.find((c) => c.isMain) || campuses[0];
    setItemForm({
      sku: `INV-${String(items.length + 1).padStart(4, '0')}`,
      name: '',
      category: 'LAB_CONSUMABLES',
      unit: 'Units',
      quantity: '0',
      reorderLevel: '10',
      unitCostNaira: '0',
      location: '',
      campusId: defaultCampus?.id || '',
      supplier: '',
      condition: 'GOOD',
    });
    setIsItemModalOpen(true);
  };

  const openEditItem = (item: InventoryItem) => {
    setEditingItem(item);
    setItemForm({
      sku: item.sku,
      name: item.name,
      category: item.category,
      unit: item.unit,
      quantity: String(item.quantity),
      reorderLevel: String(item.reorderLevel),
      unitCostNaira: String(Math.round((item.unitCostKobo || 0) / 100)),
      location: item.location,
      campusId: item.campusId || '',
      supplier: item.supplier || '',
      condition: item.condition,
    });
    setIsItemModalOpen(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemForm.name.trim() || !itemForm.sku.trim()) {
      showToast({ type: 'warning', title: 'Missing Fields', message: 'Item SKU and name are required.' });
      return;
    }
    const matchedCampus = campuses.find((c) => c.id === itemForm.campusId);
    const now = new Date().toISOString();

    if (editingItem) {
      // Quantity is intentionally locked on edit to prevent silent stock tampering;
      // all stock changes must go through Receive Stock (+ In), Issue Stock (- Issue), or Approved Requisitions.
      const updated: InventoryItem = {
        ...editingItem,
        sku: itemForm.sku.trim().toUpperCase(),
        name: itemForm.name.trim(),
        category: itemForm.category,
        unit: itemForm.unit.trim() || 'Units',
        quantity: editingItem.quantity,
        reorderLevel: Math.max(0, Number(itemForm.reorderLevel) || 0),
        unitCostKobo: nairaToKobo(Math.max(0, Number(itemForm.unitCostNaira) || 0)),
        location: itemForm.location.trim() || 'Central Store',
        campusId: matchedCampus?.id || undefined,
        campusName: matchedCampus?.name || undefined,
        supplier: itemForm.supplier.trim(),
        condition: itemForm.condition,
        updatedAt: now,
      };
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      recordAudit('INVENTORY_ITEM_UPDATED', 'INVENTORY', updated.sku, { name: updated.name, qty: updated.quantity });
      showToast({ type: 'success', title: 'Item Updated', message: `${updated.name} saved.` });
    } else {
      const created: InventoryItem = {
        id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        sku: itemForm.sku.trim().toUpperCase(),
        name: itemForm.name.trim(),
        category: itemForm.category,
        unit: itemForm.unit.trim() || 'Units',
        quantity: Math.max(0, Number(itemForm.quantity) || 0),
        reorderLevel: Math.max(0, Number(itemForm.reorderLevel) || 0),
        unitCostKobo: nairaToKobo(Math.max(0, Number(itemForm.unitCostNaira) || 0)),
        location: itemForm.location.trim() || 'Central Store',
        campusId: matchedCampus?.id || undefined,
        campusName: matchedCampus?.name || undefined,
        supplier: itemForm.supplier.trim(),
        condition: itemForm.condition,
        updatedAt: now,
      };
      setItems((prev) => [created, ...prev]);
      recordAudit('INVENTORY_ITEM_CREATED', 'INVENTORY', created.sku, { name: created.name, qty: created.quantity });
      showToast({ type: 'success', title: 'Item Added to Register', message: `${created.name} (${created.sku}) created.` });
    }
    setIsItemModalOpen(false);
  };

  const handleRecordMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const target = movementModal.item;
    if (!target) return;
    const qty = Math.max(1, Number(movementForm.quantity) || 0);
    if (movementModal.type === 'STOCK_OUT' && qty > target.quantity) {
      showToast({
        type: 'danger',
        title: 'Insufficient Stock',
        message: `Only ${target.quantity} ${target.unit} available in stock.`,
      });
      return;
    }
    const nextBalance =
      movementModal.type === 'STOCK_IN' ? target.quantity + qty : Math.max(0, target.quantity - qty);
    const now = new Date().toISOString();
    const mv: InventoryMovement = {
      id: `mv-${Date.now()}`,
      itemId: target.id,
      sku: target.sku,
      itemName: target.name,
      type: movementModal.type,
      quantity: qty,
      balanceAfter: nextBalance,
      departmentName: movementForm.departmentName || undefined,
      recipientOrSupplier: movementForm.recipientOrSupplier.trim() || 'Central Store',
      reference: `MV-${new Date().getFullYear()}-${String(movements.length + 1).padStart(4, '0')}`,
      notes: movementForm.notes.trim(),
      recordedBy: persona?.fullName || session.fullName || 'Store Officer',
      createdAt: now,
    };

    setItems((prev) =>
      prev.map((i) => (i.id === target.id ? { ...i, quantity: nextBalance, updatedAt: now } : i))
    );
    setMovements((prev) => [mv, ...prev]);
    recordAudit(
      movementModal.type === 'STOCK_IN' ? 'INVENTORY_STOCK_IN' : 'INVENTORY_STOCK_OUT',
      'INVENTORY',
      target.sku,
      { quantity: qty, balanceAfter: nextBalance }
    );
    showToast({
      type: 'success',
      title: movementModal.type === 'STOCK_IN' ? 'Stock Received' : 'Stock Issued',
      message: `${qty} ${target.unit} of ${target.name} recorded. Balance: ${nextBalance}.`,
    });
    setMovementModal({ open: false, item: null, type: 'STOCK_IN' });
  };

  const handleCreateRequisition = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = items.find((i) => i.id === reqForm.itemId);
    if (!matched) {
      showToast({ type: 'warning', title: 'Select Item', message: 'Choose an item from the inventory register.' });
      return;
    }
    const qty = Math.max(1, Number(reqForm.quantityRequested) || 1);
    const created: InventoryRequisition = {
      id: `req-${Date.now()}`,
      reqNumber: `REQ-${new Date().getFullYear()}-${String(requisitions.length + 1).padStart(4, '0')}`,
      itemId: matched.id,
      sku: matched.sku,
      itemName: matched.name,
      quantityRequested: qty,
      departmentName: reqForm.departmentName || departments[0]?.name || 'General Administration',
      requestedBy: persona?.fullName || session.fullName || 'Staff Member',
      purpose: reqForm.purpose.trim() || 'Operational departmental use',
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };
    setRequisitions((prev) => [created, ...prev]);
    recordAudit('INVENTORY_REQUISITION_CREATED', 'INVENTORY_REQUISITION', created.reqNumber, {
      item: created.itemName,
      qty,
    });
    showToast({ type: 'success', title: 'Requisition Submitted', message: `${created.reqNumber} awaiting approval.` });
    setIsReqModalOpen(false);
    setReqForm({ itemId: '', quantityRequested: '1', departmentName: '', purpose: '' });
  };

  const handleApproveRequisition = (req: InventoryRequisition) => {
    const target = items.find((i) => i.id === req.itemId);
    if (!target || target.quantity < req.quantityRequested) {
      showToast({
        type: 'danger',
        title: 'Insufficient Stock',
        message: `Cannot issue ${req.quantityRequested} units; only ${target?.quantity || 0} available.`,
      });
      return;
    }
    const nextBalance = target.quantity - req.quantityRequested;
    const now = new Date().toISOString();
    const reviewer = persona?.fullName || session.fullName || 'Administrator';
    setItems((prev) =>
      prev.map((i) => (i.id === target.id ? { ...i, quantity: nextBalance, updatedAt: now } : i))
    );
    setRequisitions((prev) =>
      prev.map((r) => (r.id === req.id ? { ...r, status: 'APPROVED_ISSUED', reviewedBy: reviewer } : r))
    );
    setMovements((prev) => [
      {
        id: `mv-${Date.now()}`,
        itemId: target.id,
        sku: target.sku,
        itemName: target.name,
        type: 'STOCK_OUT',
        quantity: req.quantityRequested,
        balanceAfter: nextBalance,
        departmentName: req.departmentName,
        recipientOrSupplier: req.requestedBy,
        reference: req.reqNumber,
        notes: req.purpose,
        recordedBy: reviewer,
        createdAt: now,
      },
      ...prev,
    ]);
    recordAudit('INVENTORY_REQUISITION_APPROVED', 'INVENTORY_REQUISITION', req.reqNumber, {
      issuedQty: req.quantityRequested,
      balanceAfter: nextBalance,
    });
    showToast({
      type: 'success',
      title: 'Requisition Approved & Issued',
      message: `${req.quantityRequested} ${target.unit} issued to ${req.departmentName}.`,
    });
  };

  const handleDeclineRequisition = (req: InventoryRequisition) => {
    const reviewer = persona?.fullName || session.fullName || 'Administrator';
    setRequisitions((prev) =>
      prev.map((r) => (r.id === req.id ? { ...r, status: 'DECLINED', reviewedBy: reviewer } : r))
    );
    recordAudit('INVENTORY_REQUISITION_DECLINED', 'INVENTORY_REQUISITION', req.reqNumber);
    showToast({ type: 'info', title: 'Requisition Declined', message: `${req.reqNumber} marked as declined.` });
  };

  const handlePrintRegister = () => {
    printInstitutionalDocument({
      title: 'Institutional Inventory & Asset Register',
      badgeText: 'OFFICIAL STORE & ASSET VALUATION REPORT',
      referenceNo: `${schoolProfile?.institutionAcronym || 'SCH'}/INV/${new Date().getFullYear()}`,
      schoolProfile,
      officeSubtitle: 'Central Store, Procurement & Asset Control Unit',
      metaItems: [
        { label: 'Total Tracked Items', value: String(scopedItems.length), highlight: true },
        { label: 'Low / Out-of-Stock Items', value: String(lowStockItems.length) },
        { label: 'Total Asset Valuation', value: formatNaira(totalValuationKobo), highlight: true },
        { label: 'Prepared By', value: persona?.fullName || session.fullName || 'Administrator' },
      ],
      tableColumns: [
        { key: 'sku', header: 'Item Code', highlight: true },
        { key: 'name', header: 'Item / Asset Name', bold: true },
        { key: 'category', header: 'Category' },
        { key: 'location', header: 'Store / Location' },
        { key: 'qty', header: 'In Stock', align: 'center', bold: true },
        { key: 'value', header: 'Total Value', align: 'right', highlight: true },
      ],
      tableData: scopedItems.map((i) => ({
        sku: i.sku,
        name: i.name,
        category: CATEGORY_LABEL[i.category] || i.category,
        location: i.campusName ? `${i.location} (${i.campusName})` : i.location,
        qty: `${i.quantity} ${i.unit}`,
        value: formatNaira(i.quantity * i.unitCostKobo),
      })),
      stampText: 'INVENTORY VERIFIED',
    });
  };

  const stockColumns = [
    {
      key: 'sku',
      header: 'Item & Code',
      render: (i: InventoryItem) => (
        <div>
          <span className="font-bold text-slate-900 block">{i.name}</span>
          <span className="text-[11px] text-slate-500">
            {i.sku} &bull; {CATEGORY_LABEL[i.category] || i.category}
          </span>
        </div>
      ),
    },
    {
      key: 'location',
      header: 'Location / Campus',
      render: (i: InventoryItem) => (
        <div className="text-xs">
          <span className="font-medium text-slate-800 block">{i.location}</span>
          {i.campusName && <span className="text-[11px] text-slate-500">{i.campusName}</span>}
        </div>
      ),
    },
    {
      key: 'quantity',
      header: 'Stock Balance',
      render: (i: InventoryItem) => {
        const isOut = i.quantity <= 0;
        const isLow = !isOut && i.quantity <= i.reorderLevel;
        return (
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-900">
              {i.quantity.toLocaleString()} {i.unit}
            </span>
            <Badge variant={isOut ? 'danger' : isLow ? 'warning' : 'success'} size="sm">
              {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock'}
            </Badge>
          </div>
        );
      },
    },
    {
      key: 'value',
      header: 'Valuation',
      render: (i: InventoryItem) => (
        <div className="text-xs">
          <span className="font-bold text-slate-900 block">{formatNaira(i.quantity * i.unitCostKobo)}</span>
          <span className="text-[11px] text-slate-500">{formatNaira(i.unitCostKobo)} / {i.unit}</span>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (i: InventoryItem) => (
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            className="text-[11px] px-2 h-7"
            onClick={() => {
              setMovementForm({ quantity: '1', departmentName: '', recipientOrSupplier: i.supplier || '', notes: '' });
              setMovementModal({ open: true, item: i, type: 'STOCK_IN' });
            }}
          >
            + In
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="text-[11px] px-2 h-7"
            disabled={i.quantity <= 0}
            onClick={() => {
              setMovementForm({ quantity: '1', departmentName: departments[0]?.name || '', recipientOrSupplier: '', notes: '' });
              setMovementModal({ open: true, item: i, type: 'STOCK_OUT' });
            }}
          >
            - Issue
          </Button>
          <button
            type="button"
            onClick={() => openEditItem(i)}
            className="p-1.5 rounded-[4px] text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            aria-label={`Edit ${i.name}`}
          >
            <Edit2 size={14} />
          </button>
          {canApprove && (
            <button
              type="button"
              onClick={() => setDeleteTarget(i)}
              className="p-1.5 rounded-[4px] text-slate-500 hover:text-red-600 hover:bg-red-50"
              aria-label={`Delete ${i.name}`}
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      ),
    },
  ];

  const movementColumns = [
    {
      key: 'reference',
      header: 'Ref & Date',
      render: (m: InventoryMovement) => (
        <div>
          <span className="font-bold text-slate-900 block">{m.reference}</span>
          <span className="text-[11px] text-slate-500">{m.createdAt.slice(0, 10)}</span>
        </div>
      ),
    },
    {
      key: 'itemName',
      header: 'Item',
      render: (m: InventoryMovement) => (
        <div>
          <span className="font-semibold text-slate-900 block">{m.itemName}</span>
          <span className="text-[11px] text-slate-500">{m.sku}</span>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Movement',
      render: (m: InventoryMovement) => (
        <Badge variant={m.type === 'STOCK_IN' ? 'success' : 'warning'} size="sm">
          {m.type === 'STOCK_IN' ? `+${m.quantity} Stock In` : `-${m.quantity} Issued`}
        </Badge>
      ),
    },
    {
      key: 'recipientOrSupplier',
      header: 'Dept / Recipient / Supplier',
      render: (m: InventoryMovement) => (
        <div className="text-xs">
          <span className="font-medium text-slate-800 block">{m.recipientOrSupplier}</span>
          {m.departmentName && <span className="text-[11px] text-slate-500">{m.departmentName}</span>}
        </div>
      ),
    },
    {
      key: 'balanceAfter',
      header: 'Balance After',
      render: (m: InventoryMovement) => <span className="font-bold text-slate-900">{m.balanceAfter}</span>,
    },
  ];

  const requisitionColumns = [
    {
      key: 'reqNumber',
      header: 'Requisition',
      render: (r: InventoryRequisition) => (
        <div>
          <span className="font-bold text-slate-900 block">{r.reqNumber}</span>
          <span className="text-[11px] text-slate-500">{r.createdAt.slice(0, 10)}</span>
        </div>
      ),
    },
    {
      key: 'itemName',
      header: 'Item & Qty',
      render: (r: InventoryRequisition) => (
        <div>
          <span className="font-semibold text-slate-900 block">{r.itemName}</span>
          <span className="text-[11px] text-slate-500">
            {r.sku} &bull; Qty: <strong>{r.quantityRequested}</strong>
          </span>
        </div>
      ),
    },
    {
      key: 'departmentName',
      header: 'Department & Requester',
      render: (r: InventoryRequisition) => (
        <div>
          <span className="font-medium text-slate-800 block">{r.departmentName}</span>
          <span className="text-[11px] text-slate-500">{r.requestedBy}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r: InventoryRequisition) => (
        <Badge
          variant={r.status === 'APPROVED_ISSUED' ? 'success' : r.status === 'DECLINED' ? 'danger' : 'warning'}
          size="sm"
        >
          {r.status === 'APPROVED_ISSUED' ? 'Approved & Issued' : r.status === 'DECLINED' ? 'Declined' : 'Pending'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Review',
      render: (r: InventoryRequisition) =>
        r.status === 'PENDING' && canApprove ? (
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322] text-[11px] h-7 px-2.5"
              leftIcon={<CheckCircle2 size={12} />}
              onClick={() => handleApproveRequisition(r)}
            >
              Approve &amp; Issue
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="text-[11px] h-7 px-2"
              leftIcon={<XCircle size={12} />}
              onClick={() => handleDeclineRequisition(r)}
            >
              Decline
            </Button>
          </div>
        ) : (
          <span className="text-[11px] text-slate-500">{r.reviewedBy ? `By ${r.reviewedBy}` : '—'}</span>
        ),
    },
  ];

  return (
    <div className="space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Inventory &amp; Asset Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track lab consumables, medical equipment, IT hardware, stock movements, and departmental requisitions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<Download size={14} />}
            onClick={() =>
              exportToCsv({
                filename: `${schoolProfile?.institutionAcronym || 'school'}-inventory.csv`,
                columns: [
                  { key: 'sku', header: 'SKU' },
                  { key: 'name', header: 'Name' },
                  { key: 'category', header: 'Category', format: (v) => CATEGORY_LABEL[v as InventoryCategory] || v },
                  { key: 'location', header: 'Location' },
                  { key: 'quantity', header: 'Quantity' },
                  { key: 'unit', header: 'Unit' },
                  { key: 'reorderLevel', header: 'Reorder Level' },
                  { key: 'unitCostKobo', header: 'Unit Cost (NGN)', format: (v) => Math.round(Number(v || 0) / 100) },
                  { key: 'totalValue', header: 'Total Value (NGN)', format: (_, row) => Math.round((row.quantity * row.unitCostKobo) / 100) },
                ],
                data: scopedItems,
              })
            }
          >
            Export CSV
          </Button>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<ClipboardList size={14} />}
            onClick={() => setIsReqModalOpen(true)}
          >
            Request Stock
          </Button>
          <Button
            size="sm"
            variant="primary"
            className="bg-[#0F7640] hover:bg-[#093322]"
            leftIcon={<Plus size={14} />}
            onClick={openAddItem}
          >
            Add Item / Asset
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Tracked Items</span>
            <Package className="w-4 h-4 text-[#0F7640]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{scopedItems.length.toLocaleString()}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Active store &amp; fixed assets</p>
        </Card>
        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Valuation</span>
            <Wallet className="w-4 h-4 text-[#0F7640]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{formatNaira(totalValuationKobo)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Current stock value</p>
        </Card>
        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Low / Out of Stock</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{lowStockItems.length}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Items at or below reorder threshold</p>
        </Card>
        <Card className="p-4 border border-slate-200 rounded-[4px] shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pending Requisitions</span>
            <Layers className="w-4 h-4 text-[#0F7640]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{pendingReqsCount}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">{movements.length} total stock movements</p>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs
        activeTab={activeTab}
        onChange={handleTabChange}
        tabs={[
          { id: 'stock', label: `Stock & Asset Register (${scopedItems.length})` },
          { id: 'movements', label: `Stock In / Issue Log (${movements.length})` },
          { id: 'requisitions', label: `Department Requisitions (${requisitions.length})` },
          { id: 'reports', label: 'Low-Stock & Valuation' },
        ]}
      />

      {/* TAB 1: STOCK REGISTER */}
      {activeTab === 'stock' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <Table
            columns={stockColumns}
            data={filteredItems}
            keyExtractor={(i) => i.id}
            isDense={isDense}
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search SKU, item name, store location, or supplier..."
            toolbarFilters={
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-48">
                  <Select
                    value={categoryFilter}
                    onChange={setCategoryFilter}
                    options={[{ value: 'ALL', label: 'All Categories' }, ...CATEGORY_OPTIONS]}
                  />
                </div>
                <div className="w-36">
                  <Select
                    value={stockFilter}
                    onChange={setStockFilter}
                    options={[
                      { value: 'ALL', label: 'All Levels' },
                      { value: 'IN_STOCK', label: 'In Stock' },
                      { value: 'LOW', label: 'Low Stock' },
                      { value: 'OUT', label: 'Out of Stock' },
                    ]}
                  />
                </div>
              </div>
            }
          />
        </Card>
      )}

      {/* TAB 2: MOVEMENTS */}
      {activeTab === 'movements' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <Table
            columns={movementColumns}
            data={movements.filter((m) => {
              const q = movementSearch.trim().toLowerCase();
              if (!q) return true;
              return `${m.reference} ${m.sku} ${m.itemName} ${m.recipientOrSupplier} ${m.departmentName || ''}`
                .toLowerCase()
                .includes(q);
            })}
            keyExtractor={(m) => m.id}
            isDense={isDense}
            searchValue={movementSearch}
            onSearchChange={setMovementSearch}
            searchPlaceholder="Search movement ref, item, department, or recipient..."
          />
        </Card>
      )}

      {/* TAB 3: REQUISITIONS */}
      {activeTab === 'requisitions' && (
        <Card className="border border-slate-200 rounded-[4px] shadow-sm">
          <Table
            columns={requisitionColumns}
            data={requisitions.filter((r) => {
              const q = reqSearch.trim().toLowerCase();
              if (!q) return true;
              return `${r.reqNumber} ${r.itemName} ${r.departmentName} ${r.requestedBy}`
                .toLowerCase()
                .includes(q);
            })}
            keyExtractor={(r) => r.id}
            isDense={isDense}
            searchValue={reqSearch}
            onSearchChange={setReqSearch}
            searchPlaceholder="Search requisition number, item, or department..."
          />
        </Card>
      )}

      {/* TAB 4: LOW-STOCK & VALUATION REPORT */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Official Store &amp; Asset Valuation Report</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Print an accredited stock valuation and reorder audit sheet for bursary and management review.
              </p>
            </div>
            <Button
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322]"
              leftIcon={<Printer size={14} />}
              onClick={handlePrintRegister}
            >
              Print Inventory Register
            </Button>
          </Card>

          <Card className="p-5 border border-slate-200 rounded-[4px] shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Reorder Alerts ({lowStockItems.length})</h3>
            {lowStockItems.length === 0 ? (
              <p className="text-xs text-slate-500">All tracked items are currently above their reorder threshold.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {lowStockItems.map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-bold text-slate-900 block">{item.name}</span>
                      <span className="text-slate-500">
                        {item.sku} &bull; {item.location} &bull; Reorder at {item.reorderLevel} {item.unit}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={item.quantity === 0 ? 'danger' : 'warning'} size="sm">
                        {item.quantity} {item.unit} left
                      </Badge>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setMovementForm({ quantity: '10', departmentName: '', recipientOrSupplier: item.supplier || '', notes: 'Reorder restock' });
                          setMovementModal({ open: true, item, type: 'STOCK_IN' });
                        }}
                      >
                        Restock
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* MODAL: ADD / EDIT ITEM */}
      <Modal
        isOpen={isItemModalOpen}
        onClose={() => setIsItemModalOpen(false)}
        title={editingItem ? 'Edit Inventory Item' : 'Add Inventory Item / Asset'}
        size="md"
      >
        <form onSubmit={handleSaveItem} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Item Code"
              value={itemForm.sku}
              onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })}
              required
            />
            <div className="sm:col-span-2">
              <Input
                label="Item / Asset Name"
                placeholder="e.g. Digital Microscope or Latex Gloves (Box)"
                value={itemForm.name}
                onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Category"
              value={itemForm.category}
              onChange={(v) => setItemForm({ ...itemForm, category: v as InventoryCategory })}
              options={CATEGORY_OPTIONS}
            />
            <Input
              label="Store / Room Location"
              placeholder="e.g. Central Store or Biology Lab"
              value={itemForm.location}
              onChange={(e) => setItemForm({ ...itemForm, location: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input
              label={editingItem ? 'Quantity (Locked)' : 'Opening Qty'}
              type="number"
              value={itemForm.quantity}
              onChange={(e) => setItemForm({ ...itemForm, quantity: e.target.value })}
              disabled={Boolean(editingItem)}
              required={!editingItem}
            />
            <Input
              label="Unit"
              placeholder="Units / Boxes"
              value={itemForm.unit}
              onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })}
            />
            <Input
              label="Reorder Level"
              type="number"
              value={itemForm.reorderLevel}
              onChange={(e) => setItemForm({ ...itemForm, reorderLevel: e.target.value })}
            />
            <Input
              label="Unit Cost (₦)"
              type="number"
              value={itemForm.unitCostNaira}
              onChange={(e) => setItemForm({ ...itemForm, unitCostNaira: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Supplier / Vendor (Optional)"
              placeholder="e.g. MedEquip Nigeria Ltd"
              value={itemForm.supplier}
              onChange={(e) => setItemForm({ ...itemForm, supplier: e.target.value })}
            />
            {campuses.length > 0 ? (
              <Select
                label="Campus Branch"
                value={itemForm.campusId}
                onChange={(v) => setItemForm({ ...itemForm, campusId: v })}
                options={campuses.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` }))}
              />
            ) : (
              <Select
                label="Asset Condition"
                value={itemForm.condition}
                onChange={(v) => setItemForm({ ...itemForm, condition: v as InventoryCondition })}
                options={[
                  { value: 'GOOD', label: 'Good / Operational' },
                  { value: 'FAIR', label: 'Fair' },
                  { value: 'UNDER_REPAIR', label: 'Under Repair' },
                  { value: 'DECOMMISSIONED', label: 'Decommissioned' },
                ]}
              />
            )}
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setIsItemModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]">
              {editingItem ? 'Save Changes' : 'Add to Register'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: STOCK IN / STOCK OUT */}
      <Modal
        isOpen={movementModal.open}
        onClose={() => setMovementModal({ open: false, item: null, type: 'STOCK_IN' })}
        title={
          movementModal.type === 'STOCK_IN'
            ? `Receive Stock — ${movementModal.item?.name || ''}`
            : `Issue Stock — ${movementModal.item?.name || ''}`
        }
        size="sm"
      >
        <form onSubmit={handleRecordMovement} className="space-y-4 text-xs">
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-[4px] flex items-center justify-between">
            <span className="text-slate-600">Current Balance:</span>
            <span className="font-bold text-slate-900">
              {movementModal.item?.quantity || 0} {movementModal.item?.unit || 'Units'}
            </span>
          </div>
          <Input
            label={movementModal.type === 'STOCK_IN' ? 'Quantity Received' : 'Quantity to Issue'}
            type="number"
            value={movementForm.quantity}
            onChange={(e) => setMovementForm({ ...movementForm, quantity: e.target.value })}
            required
          />
          {movementModal.type === 'STOCK_OUT' && departments.length > 0 && (
            <Select
              label="Receiving Department"
              value={movementForm.departmentName}
              onChange={(v) => setMovementForm({ ...movementForm, departmentName: v })}
              options={departments.filter((d) => !d.isArchived).map((d) => ({ value: d.name, label: d.name }))}
            />
          )}
          <Input
            label={movementModal.type === 'STOCK_IN' ? 'Supplier / Delivery Source' : 'Received By (Staff Name)'}
            value={movementForm.recipientOrSupplier}
            onChange={(e) => setMovementForm({ ...movementForm, recipientOrSupplier: e.target.value })}
            required
          />
          <Input
            label="Reference / Notes (Optional)"
            value={movementForm.notes}
            onChange={(e) => setMovementForm({ ...movementForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setMovementModal({ open: false, item: null, type: 'STOCK_IN' })}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-[#0F7640] hover:bg-[#093322]"
              leftIcon={movementModal.type === 'STOCK_IN' ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
            >
              {movementModal.type === 'STOCK_IN' ? 'Confirm Receipt' : 'Confirm Issuance'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: NEW REQUISITION */}
      <Modal
        isOpen={isReqModalOpen}
        onClose={() => setIsReqModalOpen(false)}
        title="Submit Departmental Requisition"
        size="sm"
      >
        <form onSubmit={handleCreateRequisition} className="space-y-4 text-xs">
          <Select
            label="Select Inventory Item"
            value={reqForm.itemId}
            onChange={(v) => setReqForm({ ...reqForm, itemId: v })}
            placeholder={scopedItems.length > 0 ? 'Choose item...' : 'Add inventory items first'}
            options={scopedItems.map((i) => ({
              value: i.id,
              label: `${i.name} (${i.quantity} ${i.unit} in stock)`,
            }))}
          />
          <Input
            label="Quantity Requested"
            type="number"
            value={reqForm.quantityRequested}
            onChange={(e) => setReqForm({ ...reqForm, quantityRequested: e.target.value })}
            required
          />
          {departments.length > 0 && (
            <Select
              label="Department"
              value={reqForm.departmentName}
              onChange={(v) => setReqForm({ ...reqForm, departmentName: v })}
              options={departments.filter((d) => !d.isArchived).map((d) => ({ value: d.name, label: d.name }))}
            />
          )}
          <Input
            label="Purpose / Justification"
            placeholder="e.g. Semester practical lab sessions"
            value={reqForm.purpose}
            onChange={(e) => setReqForm({ ...reqForm, purpose: e.target.value })}
            required
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button type="button" variant="secondary" size="sm" onClick={() => setIsReqModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" className="bg-[#0F7640] hover:bg-[#093322]">
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: CONFIRM DELETE */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Inventory Item"
        size="sm"
      >
        <div className="space-y-4 text-xs">
          <p className="text-slate-600">
            Remove <strong className="text-slate-900">{deleteTarget?.name}</strong> ({deleteTarget?.sku}) from your school&apos;s inventory register? Existing movement logs remain in the audit trail.
          </p>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                if (!deleteTarget) return;
                setItems((prev) => prev.filter((i) => i.id !== deleteTarget.id));
                recordAudit('INVENTORY_ITEM_DELETED', 'INVENTORY', deleteTarget.sku, { name: deleteTarget.name });
                showToast({ type: 'info', title: 'Item Deleted', message: `${deleteTarget.name} removed.` });
                setDeleteTarget(null);
              }}
            >
              Delete Item
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
