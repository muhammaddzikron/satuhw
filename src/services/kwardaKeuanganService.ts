import {
  FinanceAuditLog,
  FinanceBill,
  FinanceBundleData,
  FinanceEntityStatus,
  FinanceFeeType,
  FinancePayment,
  FinanceTargetScope,
  FinanceTreasurerContact,
  User,
} from '../types';
import { fetchSheetsApi, postSheetsApi } from '../utils/sheetsClient';
import { getKwardaPtmaByCode, getKwardaPtmaMasterList } from '../utils/kwardaPtmaUtils';
import { canManageBendaharaContact, canManageKwardaFinance } from '../utils/authRoles';
import { normalizeWhatsappNumber, parseRupiahInput } from '../utils/keuanganUtils';

const STORAGE_KEY = 'satuhw_kwarda_keuangan_bundle_v1';
const BROADCAST_CHANNEL = 'satuhw_realtime_kwarda_keuangan';

type FinanceListener = (info?: { forceRefresh?: boolean }) => void;

const listeners = new Set<FinanceListener>();
let broadcastChannel: BroadcastChannel | null = null;
let lastRemoteSyncAt = 0;
let pendingFetchPromise: Promise<FinanceBundleData> | null = null;

function getEmptyBundle(): FinanceBundleData {
  return {
    feeTypes: [],
    bills: [],
    payments: [],
    treasurer: null,
    auditLogs: [],
  };
}

function normalizeBundleOrgNames(bundle: FinanceBundleData): FinanceBundleData {
  return {
    ...bundle,
    bills: bundle.bills.map((b) => {
      const canonical = getKwardaPtmaByCode(b.orgCode);
      return canonical ? { ...b, orgName: canonical.name, orgType: canonical.type } : b;
    }),
    payments: bundle.payments.map((p) => {
      const canonical = getKwardaPtmaByCode(p.orgCode);
      return canonical ? { ...p, orgName: canonical.name } : p;
    }),
  };
}

function readLocalBundle(): FinanceBundleData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getEmptyBundle();
    const parsed = JSON.parse(raw);
    return normalizeBundleOrgNames({
      feeTypes: Array.isArray(parsed.feeTypes) ? parsed.feeTypes : [],
      bills: Array.isArray(parsed.bills) ? parsed.bills : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      treasurer: parsed.treasurer && typeof parsed.treasurer === 'object' ? parsed.treasurer : null,
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    });
  } catch {
    return getEmptyBundle();
  }
}

function writeLocalBundle(bundle: FinanceBundleData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
  } catch (err) {
    console.warn('[Keuangan] Failed writing local cache:', err);
  }
}

function initBroadcast() {
  if (typeof window === 'undefined') return;
  if (!broadcastChannel && 'BroadcastChannel' in window) {
    try {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL);
      broadcastChannel.onmessage = (evt) => {
        notifyListeners({ forceRefresh: Boolean(evt?.data?.forceRefresh) });
      };
    } catch {
      // Ignore if BroadcastChannel unsupported
    }
  }
}

if (typeof window !== 'undefined') {
  initBroadcast();
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      notifyListeners({ forceRefresh: false });
    }
  });
}

function notifyListeners(info?: { forceRefresh?: boolean }) {
  listeners.forEach((cb) => {
    try {
      cb(info);
    } catch {
      // Ignore subscriber errors
    }
  });
}

function broadcastChange(forceRefresh = false) {
  notifyListeners({ forceRefresh });
  try {
    broadcastChannel?.postMessage({ type: 'FINANCE_UPDATED', forceRefresh, ts: Date.now() });
  } catch {
    // Ignore
  }
}

function buildActorPayload(actor: User | null) {
  return {
    actorId: actor?.id || actor?.uid || '',
    actorName: actor?.namaLengkap || actor?.nama || actor?.email || 'Administrator',
    actorEmail: actor?.email || '',
    actorRole: actor?.role || actor?.activeRole || '',
  };
}

function resolveTargetEntities(scope: FinanceTargetScope, selectedCodes: string[]) {
  const master = getKwardaPtmaMasterList();
  if (scope === 'all') return master;
  if (scope === 'kwarda') return master.filter((m) => m.type === 'Kwarda');
  if (scope === 'ptma') return master.filter((m) => m.type === 'Qabilah PTMA');
  const codeSet = new Set(selectedCodes.map((c) => String(c).trim().padStart(2, '0')));
  return master.filter((m) => codeSet.has(m.code));
}

function appendLocalAudit(
  bundle: FinanceBundleData,
  actor: User | null,
  entry: Omit<FinanceAuditLog, 'id' | 'actorId' | 'actorName' | 'actorEmail' | 'actorRole' | 'createdAt'>
): FinanceAuditLog {
  const act = buildActorPayload(actor);
  const log: FinanceAuditLog = {
    id: `AUD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    ...entry,
    actorId: act.actorId,
    actorName: act.actorName,
    actorEmail: act.actorEmail,
    actorRole: act.actorRole,
    createdAt: new Date().toISOString(),
  };
  bundle.auditLogs = [log, ...bundle.auditLogs].slice(0, 500);
  return log;
}

function mergeBundles(local: FinanceBundleData, remote: FinanceBundleData): FinanceBundleData {
  // Prefer remote when remote has data; if remote is completely empty while local has records (e.g. before Code.gs deploy), preserve local
  const remoteHasAny =
    remote.feeTypes.length > 0 ||
    remote.bills.length > 0 ||
    remote.payments.length > 0 ||
    Boolean(remote.treasurer);

  if (!remoteHasAny) {
    return normalizeBundleOrgNames(local);
  }

  return normalizeBundleOrgNames({
    feeTypes: remote.feeTypes,
    bills: remote.bills,
    payments: remote.payments,
    treasurer: remote.treasurer || local.treasurer,
    auditLogs: remote.auditLogs.length > 0 ? remote.auditLogs : local.auditLogs,
  });
}

export interface SaveFeeTypeInput {
  id?: string;
  namaIuran: string;
  nominalDefault: number;
  periode: string;
  tanggalMulai: string;
  batasAkhir: string;
  keterangan: string;
  status: FinanceEntityStatus;
  targetScope: FinanceTargetScope;
  targetOrgCodes: string[];
  syncDefaultNominalToBills?: boolean;
  reason?: string;
}

export interface RecordPaymentInput {
  billId: string;
  nominal: number;
  tanggalBayar: string;
  metodePembayaran: string;
  noReferensi?: string;
  buktiUrl?: string;
  keterangan?: string;
  allowOverpayment?: boolean;
  clientRequestId?: string;
}

export interface UpdatePaymentInput {
  id: string;
  nominal: number;
  tanggalBayar: string;
  metodePembayaran: string;
  noReferensi?: string;
  buktiUrl?: string;
  keterangan?: string;
  allowOverpayment?: boolean;
  reason?: string;
}

export interface SaveTreasurerInput {
  id?: string;
  namaBendahara: string;
  jabatan: string;
  noWhatsapp: string;
  email?: string;
  fotoUrl?: string;
  keterangan?: string;
  status: FinanceEntityStatus;
}

export const kwardaKeuanganService = {
  subscribe(listener: FinanceListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  getLocalSnapshot(): FinanceBundleData {
    return readLocalBundle();
  },

  /**
   * Fetches complete financial bundle from Google Sheets (with local cache fallback & deduplication).
   * If orgCode is provided (for Kwarda/PTMA entity view), strictly scopes returned bills & payments to that orgCode.
   */
  async getBundle(options: {
    forceRefresh?: boolean;
    orgCode?: string;
    actor?: User | null;
  } = {}): Promise<FinanceBundleData> {
    const local = readLocalBundle();
    const now = Date.now();
    const shouldFetchRemote = Boolean(options.forceRefresh) || now - lastRemoteSyncAt > 15000;

    let result = local;
    if (shouldFetchRemote) {
      if (!pendingFetchPromise) {
        pendingFetchPromise = (async () => {
          try {
            const act = buildActorPayload(options.actor || null);
            const params: Record<string, string> = {};
            if (options.orgCode) params.orgCode = String(options.orgCode).trim().padStart(2, '0');
            if (act.actorEmail) params.actorEmail = act.actorEmail;
            if (act.actorId) params.actorId = act.actorId;
            if (act.actorRole) params.actorRole = act.actorRole;

            const remote = await fetchSheetsApi('getFinanceBundle', params);
            if (remote && typeof remote === 'object' && !remote.error && Array.isArray(remote.feeTypes)) {
              const normalizedRemote: FinanceBundleData = {
                feeTypes: remote.feeTypes || [],
                bills: remote.bills || [],
                payments: remote.payments || [],
                treasurer: remote.treasurer || null,
                auditLogs: remote.auditLogs || [],
              };
              lastRemoteSyncAt = Date.now();
              // Only overwrite full local bundle when fetching unfiltered admin view; otherwise merge selectively
              if (!options.orgCode) {
                const merged = mergeBundles(readLocalBundle(), normalizedRemote);
                writeLocalBundle(merged);
                return merged;
              }
              // Merge org-scoped data into local cache without wiping other orgs if admin switches
              const cur = readLocalBundle();
              const normCode = String(options.orgCode).trim().padStart(2, '0');
              const remoteHasOrgData =
                normalizedRemote.feeTypes.length > 0 ||
                normalizedRemote.bills.length > 0 ||
                normalizedRemote.payments.length > 0 ||
                Boolean(normalizedRemote.treasurer);
              if (remoteHasOrgData) {
                const nextBundle: FinanceBundleData = {
                  feeTypes: normalizedRemote.feeTypes.length > 0 ? normalizedRemote.feeTypes : cur.feeTypes,
                  bills: [
                    ...cur.bills.filter((b) => String(b.orgCode).padStart(2, '0') !== normCode),
                    ...normalizedRemote.bills,
                  ],
                  payments: [
                    ...cur.payments.filter((p) => String(p.orgCode).padStart(2, '0') !== normCode),
                    ...normalizedRemote.payments,
                  ],
                  treasurer: normalizedRemote.treasurer || cur.treasurer,
                  auditLogs: cur.auditLogs,
                };
                writeLocalBundle(nextBundle);
                return nextBundle;
              }
            }
          } catch (err) {
            console.warn('[Keuangan] Remote fetch fallback to local cache:', err);
          } finally {
            pendingFetchPromise = null;
          }
          return readLocalBundle();
        })();
      }
      result = await pendingFetchPromise;
    }

    if (options.orgCode) {
      const normCode = String(options.orgCode).trim().padStart(2, '0');
      return {
        feeTypes: result.feeTypes,
        bills: result.bills.filter((b) => String(b.orgCode).trim().padStart(2, '0') === normCode),
        payments: result.payments.filter((p) => String(p.orgCode).trim().padStart(2, '0') === normCode),
        treasurer: result.treasurer,
        auditLogs: [],
      };
    }

    return result;
  },

  /**
   * Creates or updates a Jenis Iuran and atomically generates per-entity bills
   * without duplicating existing (orgCode, feeTypeId, periode) records.
   */
  async saveFeeType(
    input: SaveFeeTypeInput,
    actor: User | null
  ): Promise<{ feeType: FinanceFeeType; createdBills: number; updatedBills: number }> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: hanya Super Admin atau Admin berwenang yang dapat mengelola jenis iuran.');
    }

    const namaIuran = input.namaIuran.trim();
    const periode = input.periode.trim();
    const nominalDefault = parseRupiahInput(input.nominalDefault);
    if (!namaIuran) throw new Error('Nama jenis iuran wajib diisi.');
    if (!periode) throw new Error('Tahun / periode iuran wajib diisi.');
    if (nominalDefault <= 0) throw new Error('Nominal iuran harus lebih dari Rp0.');

    const targetEntities = resolveTargetEntities(input.targetScope, input.targetOrgCodes);
    if (targetEntities.length === 0) {
      throw new Error('Pilih minimal satu sasaran Kwarda / Qabilah PTMA.');
    }

    const bundle = readLocalBundle();
    const now = new Date().toISOString();
    const act = buildActorPayload(actor);
    const id = input.id?.trim() || `IURAN-${Date.now()}`;
    const prevIdx = bundle.feeTypes.findIndex((f) => f.id === id);
    const prevFee = prevIdx >= 0 ? bundle.feeTypes[prevIdx] : null;

    const feeType: FinanceFeeType = {
      id,
      namaIuran,
      nominalDefault,
      periode,
      tanggalMulai: input.tanggalMulai.trim(),
      batasAkhir: input.batasAkhir.trim(),
      keterangan: input.keterangan.trim(),
      status: input.status,
      targetScope: input.targetScope,
      targetOrgCodes: targetEntities.map((e) => e.code),
      createdBy: prevFee?.createdBy || act.actorName,
      createdAt: prevFee?.createdAt || now,
      updatedAt: now,
    };

    if (prevIdx >= 0) {
      bundle.feeTypes[prevIdx] = feeType;
    } else {
      bundle.feeTypes = [feeType, ...bundle.feeTypes];
    }

    // Generate or update bills without duplicates (composite key: orgCode|feeTypeId|periode)
    let createdBills = 0;
    let updatedBills = 0;

    targetEntities.forEach((ent) => {
      const existingIdx = bundle.bills.findIndex(
        (b) =>
          String(b.orgCode).padStart(2, '0') === ent.code &&
          b.feeTypeId === id &&
          b.periode === periode
      );

      if (existingIdx < 0) {
        const cleanPeriode = periode.replace(/[^a-zA-Z0-9]/g, '');
        const newBill: FinanceBill = {
          id: `TAG-${ent.code}-${id}-${cleanPeriode}`,
          feeTypeId: id,
          orgCode: ent.code,
          orgName: ent.name,
          orgType: ent.type,
          namaIuran,
          periode,
          nominalTagihan: nominalDefault,
          tanggalMulai: feeType.tanggalMulai,
          batasAkhir: feeType.batasAkhir,
          keterangan: feeType.keterangan,
          statusIuran: feeType.status,
          isCustomNominal: false,
          adjustmentHistory: [],
          createdBy: act.actorName,
          createdAt: now,
          updatedAt: now,
        };
        bundle.bills.push(newBill);
        createdBills++;
      } else {
        const existing = bundle.bills[existingIdx];
        const nextNominal =
          !existing.isCustomNominal && input.syncDefaultNominalToBills
            ? nominalDefault
            : existing.nominalTagihan;
        bundle.bills[existingIdx] = {
          ...existing,
          orgName: ent.name,
          orgType: ent.type,
          namaIuran,
          nominalTagihan: nextNominal,
          tanggalMulai: feeType.tanggalMulai,
          batasAkhir: feeType.batasAkhir,
          keterangan: feeType.keterangan,
          statusIuran: feeType.status,
          updatedAt: now,
        };
        updatedBills++;
      }
    });

    // If feeType was deactivated/reactivated, propagate statusIuran to existing bills of this feeType
    bundle.bills = bundle.bills.map((b) =>
      b.feeTypeId === id && b.periode === periode ? { ...b, statusIuran: feeType.status, updatedAt: now } : b
    );

    appendLocalAudit(bundle, actor, {
      entityType: 'fee_type',
      entityId: id,
      action: prevFee ? 'UPDATE_FEE_TYPE' : 'CREATE_FEE_TYPE',
      summary: `${prevFee ? 'Perbarui' : 'Tambah'} jenis iuran "${namaIuran}" (${periode}) • Rp${nominalDefault.toLocaleString('id-ID')} (${targetEntities.length} entitas)`,
      reason: input.reason || '',
      beforeJson: prevFee ? JSON.stringify(prevFee) : '',
      afterJson: JSON.stringify(feeType),
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    // Sync to Google Sheets backend (non-blocking error tolerance if script not yet redeployed)
    try {
      await postSheetsApi({
        action: 'saveFinanceFeeType',
        feeType,
        targetEntities: targetEntities.map((e) => ({ code: e.code, name: e.name, type: e.type })),
        syncDefaultNominalToBills: Boolean(input.syncDefaultNominalToBills),
        reason: input.reason || '',
        actor: act,
      });
    } catch (err) {
      console.warn('[Keuangan] saveFinanceFeeType remote sync deferred:', err);
    }

    return { feeType, createdBills, updatedBills };
  },

  /**
   * Toggles fee type active/inactive status while preserving historical bills & transactions.
   */
  async toggleFeeTypeStatus(feeTypeId: string, actor: User | null): Promise<FinanceFeeType> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: izin administrator diperlukan.');
    }
    const bundle = readLocalBundle();
    const existing = bundle.feeTypes.find((f) => f.id === feeTypeId);
    if (!existing) throw new Error('Jenis iuran tidak ditemukan.');
    const nextStatus: FinanceEntityStatus = existing.status === 'aktif' ? 'tidak_aktif' : 'aktif';
    const res = await this.saveFeeType(
      {
        id: existing.id,
        namaIuran: existing.namaIuran,
        nominalDefault: existing.nominalDefault,
        periode: existing.periode,
        tanggalMulai: existing.tanggalMulai,
        batasAkhir: existing.batasAkhir,
        keterangan: existing.keterangan,
        status: nextStatus,
        targetScope: existing.targetScope,
        targetOrgCodes: existing.targetOrgCodes,
        reason: nextStatus === 'tidak_aktif' ? 'Nonaktifkan jenis iuran' : 'Aktifkan kembali jenis iuran',
      },
      actor
    );
    return res.feeType;
  },

  /**
   * Deletes a fee type ONLY if zero payment transactions exist for it.
   */
  async deleteFeeType(feeTypeId: string, actor: User | null): Promise<void> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: hanya administrator yang dapat menghapus jenis iuran.');
    }
    const bundle = readLocalBundle();
    const hasTx = bundle.payments.some((p) => p.feeTypeId === feeTypeId);
    if (hasTx) {
      throw new Error(
        'Jenis iuran ini sudah memiliki riwayat transaksi pembayaran sehingga tidak dapat dihapus. Silakan nonaktifkan jenis iuran sebagai gantinya agar data historis tetap aman.'
      );
    }

    const prev = bundle.feeTypes.find((f) => f.id === feeTypeId);
    bundle.feeTypes = bundle.feeTypes.filter((f) => f.id !== feeTypeId);
    bundle.bills = bundle.bills.filter((b) => b.feeTypeId !== feeTypeId);

    appendLocalAudit(bundle, actor, {
      entityType: 'fee_type',
      entityId: feeTypeId,
      action: 'DELETE_FEE_TYPE',
      summary: `Hapus jenis iuran "${prev?.namaIuran || feeTypeId}" (belum ada transaksi)`,
      beforeJson: prev ? JSON.stringify(prev) : '',
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    try {
      await postSheetsApi({
        action: 'deleteFinanceFeeType',
        feeTypeId,
        actor: buildActorPayload(actor),
      });
    } catch (err) {
      console.warn('[Keuangan] deleteFinanceFeeType remote sync deferred:', err);
    }
  },

  /**
   * Adjusts an individual Kwarda / PTMA bill nominal with mandatory audit trail,
   * automatically updating Kekurangan without erasing payment history.
   */
  async adjustBillNominal(
    billId: string,
    newNominalRaw: number,
    reason: string,
    actor: User | null
  ): Promise<FinanceBill> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: hanya administrator yang dapat menyesuaikan nominal tagihan.');
    }
    if (newNominalRaw === null || newNominalRaw === undefined || !Number.isFinite(Number(newNominalRaw))) {
      throw new Error('Nominal tagihan tidak valid.');
    }
    const newNominal = parseRupiahInput(newNominalRaw);
    if (newNominal < 0) throw new Error('Nominal tagihan tidak boleh kurang dari Rp0.');
    if (!reason.trim()) throw new Error('Alasan penyesuaian nominal wajib diisi.');

    const bundle = readLocalBundle();
    const idx = bundle.bills.findIndex((b) => b.id === billId);
    if (idx < 0) throw new Error('Data tagihan tidak ditemukan.');

    const prev = bundle.bills[idx];
    const now = new Date().toISOString();
    const act = buildActorPayload(actor);

    const updatedBill: FinanceBill = {
      ...prev,
      nominalTagihan: newNominal,
      isCustomNominal: true,
      adjustmentHistory: [
        ...(prev.adjustmentHistory || []),
        {
          oldNominal: prev.nominalTagihan,
          newNominal,
          reason: reason.trim(),
          adjustedBy: act.actorName,
          adjustedAt: now,
        },
      ],
      updatedAt: now,
    };

    bundle.bills[idx] = updatedBill;

    appendLocalAudit(bundle, actor, {
      entityType: 'bill',
      entityId: billId,
      orgCode: prev.orgCode,
      action: 'ADJUST_BILL',
      summary: `Sesuaikan tagihan ${prev.namaIuran} (${prev.orgName}): Rp${prev.nominalTagihan.toLocaleString('id-ID')} → Rp${newNominal.toLocaleString('id-ID')}`,
      reason: reason.trim(),
      beforeJson: JSON.stringify(prev),
      afterJson: JSON.stringify(updatedBill),
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    try {
      await postSheetsApi({
        action: 'saveFinanceBill',
        bill: updatedBill,
        reason: reason.trim(),
        actor: act,
      });
    } catch (err) {
      console.warn('[Keuangan] saveFinanceBill remote sync deferred:', err);
    }

    return updatedBill;
  },

  /**
   * Records a new payment transaction (partial or full), enforcing:
   * - Admin authorization
   * - Positive integer Rupiah
   * - Duplicate submit guard via clientRequestId
   * - Overpayment guard unless explicitly authorized via allowOverpayment
   * - Accumulates history without overwriting previous payments
   */
  async recordPayment(input: RecordPaymentInput, actor: User | null): Promise<FinancePayment> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: hanya Super Admin atau Admin berwenang yang dapat mencatat pembayaran.');
    }

    const nominal = parseRupiahInput(input.nominal);
    if (nominal <= 0) throw new Error('Nominal pembayaran harus lebih dari Rp0.');
    if (!input.billId) throw new Error('Jenis iuran / tagihan wajib dipilih.');
    if (!input.tanggalBayar) throw new Error('Tanggal pembayaran wajib diisi.');

    const bundle = readLocalBundle();
    const bill = bundle.bills.find((b) => b.id === input.billId);
    if (!bill) throw new Error('Tagihan tidak ditemukan.');

    // Idempotency guard against double-click / duplicate submission
    if (input.clientRequestId) {
      const dup = bundle.payments.find((p) => p.clientRequestId === input.clientRequestId);
      if (dup) return dup;
    }

    const totalAlreadyPaid = bundle.payments
      .filter((p) => p.billId === bill.id && p.status !== 'dibatalkan')
      .reduce((sum, p) => sum + parseRupiahInput(p.nominal), 0);
    const remaining = Math.max(0, bill.nominalTagihan - totalAlreadyPaid);

    if (!input.allowOverpayment && nominal > remaining) {
      throw new Error(
        `Nominal pembayaran (Rp${nominal.toLocaleString('id-ID')}) melebihi sisa tagihan (Rp${remaining.toLocaleString('id-ID')}). Centang izin pembayaran lebih jika pembayaran berlebih memang disengaja.`
      );
    }

    const now = new Date().toISOString();
    const act = buildActorPayload(actor);
    const payment: FinancePayment = {
      id: `PAY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      billId: bill.id,
      feeTypeId: bill.feeTypeId,
      orgCode: bill.orgCode,
      orgName: bill.orgName,
      namaIuran: bill.namaIuran,
      periode: bill.periode,
      nominal,
      tanggalBayar: input.tanggalBayar,
      metodePembayaran: input.metodePembayaran || 'Transfer Bank',
      noReferensi: (input.noReferensi || '').trim(),
      buktiUrl: (input.buktiUrl || '').trim(),
      keterangan: (input.keterangan || '').trim(),
      status: 'aktif',
      allowOverpayment: Boolean(input.allowOverpayment),
      clientRequestId: input.clientRequestId || `REQ-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      recordedBy: act.actorName,
      recordedById: act.actorId,
      recordedByEmail: act.actorEmail,
      createdAt: now,
      updatedAt: now,
    };

    bundle.payments = [payment, ...bundle.payments];

    appendLocalAudit(bundle, actor, {
      entityType: 'payment',
      entityId: payment.id,
      orgCode: bill.orgCode,
      action: 'CREATE_PAYMENT',
      summary: `Catat pembayaran Rp${nominal.toLocaleString('id-ID')} • ${bill.orgName} (${bill.namaIuran} ${bill.periode})`,
      afterJson: JSON.stringify(payment),
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    try {
      await postSheetsApi({
        action: 'recordFinancePayment',
        payment,
        actor: act,
      });
    } catch (err) {
      console.warn('[Keuangan] recordFinancePayment remote sync deferred:', err);
    }

    return payment;
  },

  /**
   * Edits an active payment record with audit logging and overpayment validation.
   */
  async updatePayment(input: UpdatePaymentInput, actor: User | null): Promise<FinancePayment> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: izin administrator diperlukan untuk mengubah pembayaran.');
    }

    const nominal = parseRupiahInput(input.nominal);
    if (nominal <= 0) throw new Error('Nominal pembayaran harus lebih dari Rp0.');

    const bundle = readLocalBundle();
    const idx = bundle.payments.findIndex((p) => p.id === input.id);
    if (idx < 0) throw new Error('Transaksi pembayaran tidak ditemukan.');

    const prev = bundle.payments[idx];
    if (prev.status === 'dibatalkan') {
      throw new Error('Transaksi yang sudah dibatalkan tidak dapat diedit.');
    }

    const bill = bundle.bills.find((b) => b.id === prev.billId);
    const otherPaid = bundle.payments
      .filter((p) => p.billId === prev.billId && p.status !== 'dibatalkan' && p.id !== prev.id)
      .reduce((sum, p) => sum + parseRupiahInput(p.nominal), 0);

    const allowOver = Boolean(input.allowOverpayment ?? prev.allowOverpayment);
    if (bill && !allowOver && otherPaid + nominal > bill.nominalTagihan) {
      throw new Error(
        `Total pembayaran (Rp${(otherPaid + nominal).toLocaleString('id-ID')}) melebihi nominal tagihan (Rp${bill.nominalTagihan.toLocaleString('id-ID')}).`
      );
    }

    const now = new Date().toISOString();
    const updated: FinancePayment = {
      ...prev,
      nominal,
      tanggalBayar: input.tanggalBayar || prev.tanggalBayar,
      metodePembayaran: input.metodePembayaran || prev.metodePembayaran,
      noReferensi: input.noReferensi !== undefined ? input.noReferensi.trim() : prev.noReferensi,
      buktiUrl: input.buktiUrl !== undefined ? input.buktiUrl.trim() : prev.buktiUrl,
      keterangan: input.keterangan !== undefined ? input.keterangan.trim() : prev.keterangan,
      allowOverpayment: allowOver,
      updatedAt: now,
    };

    bundle.payments[idx] = updated;

    appendLocalAudit(bundle, actor, {
      entityType: 'payment',
      entityId: prev.id,
      orgCode: prev.orgCode,
      action: 'UPDATE_PAYMENT',
      summary: `Edit transaksi ${prev.id} (${prev.orgName}): Rp${prev.nominal.toLocaleString('id-ID')} → Rp${nominal.toLocaleString('id-ID')}`,
      reason: (input.reason || '').trim(),
      beforeJson: JSON.stringify(prev),
      afterJson: JSON.stringify(updated),
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    try {
      await postSheetsApi({
        action: 'updateFinancePayment',
        payment: updated,
        reason: (input.reason || '').trim(),
        actor: buildActorPayload(actor),
      });
    } catch (err) {
      console.warn('[Keuangan] updatePayment remote sync deferred:', err);
    }

    return updated;
  },

  /**
   * Reverses / cancels a payment transaction WITHOUT hard deletion so audit history stays intact.
   */
  async reversePayment(paymentId: string, reason: string, actor: User | null): Promise<FinancePayment> {
    if (!canManageKwardaFinance(actor)) {
      throw new Error('Akses ditolak: izin administrator diperlukan untuk membatalkan transaksi.');
    }
    if (!reason.trim()) {
      throw new Error('Alasan pembatalan transaksi wajib diisi untuk pencatatan audit.');
    }

    const bundle = readLocalBundle();
    const idx = bundle.payments.findIndex((p) => p.id === paymentId);
    if (idx < 0) throw new Error('Transaksi tidak ditemukan.');

    const prev = bundle.payments[idx];
    if (prev.status === 'dibatalkan') return prev;

    const now = new Date().toISOString();
    const act = buildActorPayload(actor);
    const reversed: FinancePayment = {
      ...prev,
      status: 'dibatalkan',
      cancelReason: reason.trim(),
      cancelledBy: act.actorName,
      cancelledAt: now,
      updatedAt: now,
    };

    bundle.payments[idx] = reversed;

    appendLocalAudit(bundle, actor, {
      entityType: 'payment',
      entityId: prev.id,
      orgCode: prev.orgCode,
      action: 'REVERSE_PAYMENT',
      summary: `Batalkan transaksi Rp${prev.nominal.toLocaleString('id-ID')} • ${prev.orgName} (${prev.namaIuran} ${prev.periode})`,
      reason: reason.trim(),
      beforeJson: JSON.stringify(prev),
      afterJson: JSON.stringify(reversed),
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    try {
      await postSheetsApi({
        action: 'reverseFinancePayment',
        paymentId,
        reason: reason.trim(),
        actor: act,
      });
    } catch (err) {
      console.warn('[Keuangan] reversePayment remote sync deferred:', err);
    }

    return reversed;
  },

  /**
   * Saves Bendahara Wilayah contact settings (restricted to Super Admin / authorized Admin).
   */
  async saveTreasurerContact(
    input: SaveTreasurerInput,
    actor: User | null
  ): Promise<FinanceTreasurerContact> {
    if (!canManageBendaharaContact(actor)) {
      throw new Error('Akses ditolak: hanya Super Admin atau Admin berwenang yang dapat mengatur kontak Bendahara.');
    }

    const namaBendahara = input.namaBendahara.trim();
    const noWhatsapp = normalizeWhatsappNumber(input.noWhatsapp);
    if (!namaBendahara) throw new Error('Nama Bendahara wajib diisi.');
    if (!noWhatsapp || noWhatsapp.length < 9) {
      throw new Error('Nomor WhatsApp tidak valid. Masukkan nomor yang benar (contoh: 081234567890).');
    }

    const bundle = readLocalBundle();
    const prev = bundle.treasurer;
    const now = new Date().toISOString();
    const act = buildActorPayload(actor);

    const treasurer: FinanceTreasurerContact = {
      id: input.id || prev?.id || 'treasurer-main',
      namaBendahara,
      jabatan: input.jabatan.trim() || 'Bendahara Kwartir Wilayah',
      noWhatsapp,
      email: (input.email || '').trim(),
      fotoUrl: (input.fotoUrl || '').trim(),
      keterangan: (input.keterangan || '').trim(),
      status: input.status,
      updatedBy: act.actorName,
      updatedAt: now,
    };

    bundle.treasurer = treasurer;

    appendLocalAudit(bundle, actor, {
      entityType: 'treasurer',
      entityId: treasurer.id,
      action: prev ? 'UPDATE_TREASURER' : 'CREATE_TREASURER',
      summary: `Simpan kontak Bendahara: ${treasurer.namaBendahara} (${treasurer.status === 'aktif' ? 'Aktif' : 'Tidak Aktif'})`,
      beforeJson: prev ? JSON.stringify(prev) : '',
      afterJson: JSON.stringify(treasurer),
    });

    writeLocalBundle(bundle);
    broadcastChange(false);

    try {
      await postSheetsApi({
        action: 'saveFinanceTreasurer',
        treasurer,
        actor: act,
      });
    } catch (err) {
      console.warn('[Keuangan] saveFinanceTreasurer remote sync deferred:', err);
    }

    return treasurer;
  },
};
