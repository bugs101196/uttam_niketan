import "server-only";
import { todayIn } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";
import type { ConcessionInput } from "@/lib/validation/fees";

export type InvoiceStatus = Database["public"]["Enums"]["invoice_status"];
export type PaymentMethod = Database["public"]["Enums"]["payment_method"];
export type PaymentStatus = Database["public"]["Enums"]["payment_status"];

type SupabaseClient = ReturnType<typeof createClient> extends Promise<infer T> ? T : never;

export interface InvoiceLineItem {
  feeHeadId: string;
  name: string;
  nameHi: string | null;
  amount: number;
}

export interface Payment {
  id: string;
  amount: number; // positive = payment, negative = reversal or refund
  method: PaymentMethod;
  status: PaymentStatus; // 'completed' = a payment, 'reversed' = a reversal entry -- descriptive only
  note: string | null;
  reversedPaymentId: string | null;
  refundReason: string | null; // set only for a record_refund() row -- distinguishes it from a plain reversal
  createdAt: string;
}

export interface InvoiceDetail {
  id: string;
  studentId: string;
  label: string;
  totalAmount: number;
  status: InvoiceStatus;
  createdAt: string;
  dueDate: string | null;
  overdue: boolean; // due_date has passed and a balance remains -- never true for paid/waived invoices
  items: InvoiceLineItem[];
  payments: Payment[];
  balance: number; // totalAmount minus the sum of every payment's signed amount
}

type InvoiceRow = {
  id: string;
  student_id: string;
  label: string;
  total_amount: number;
  status: InvoiceStatus;
  created_at: string;
  due_date: string | null;
};

/** Joins invoice_items and fee_payments onto a batch of already-fetched invoice rows. */
async function attachLines(supabase: SupabaseClient, invoices: InvoiceRow[]): Promise<InvoiceDetail[]> {
  if (invoices.length === 0) return [];
  const ids = invoices.map((i) => i.id);

  const [itemsResult, paymentsResult] = await Promise.all([
    supabase
      .from("invoice_items")
      .select("invoice_id, amount, fee_heads!inner(id, name, name_hi)")
      .in("invoice_id", ids),
    supabase
      .from("fee_payments")
      .select("id, invoice_id, amount, method, status, note, reversed_payment_id, created_at")
      .in("invoice_id", ids)
      .order("created_at"),
  ]);
  if (itemsResult.error) throw itemsResult.error;
  if (paymentsResult.error) throw paymentsResult.error;

  const paymentIds = (paymentsResult.data ?? []).map((p) => p.id);
  const { data: refunds, error: refundsError } = paymentIds.length
    ? await supabase.from("fee_refunds").select("payment_id, reason").in("payment_id", paymentIds)
    : { data: [], error: null };
  if (refundsError) throw refundsError;
  const refundReasonByPayment = new Map((refunds ?? []).map((r) => [r.payment_id, r.reason]));

  return invoices.map((inv) => {
    const items = (itemsResult.data ?? [])
      .filter((it) => it.invoice_id === inv.id)
      .map((it) => ({ feeHeadId: it.fee_heads.id, name: it.fee_heads.name, nameHi: it.fee_heads.name_hi, amount: it.amount }));
    const payments = (paymentsResult.data ?? [])
      .filter((p) => p.invoice_id === inv.id)
      .map((p) => ({
        id: p.id,
        amount: p.amount,
        method: p.method,
        status: p.status,
        note: p.note,
        reversedPaymentId: p.reversed_payment_id,
        refundReason: refundReasonByPayment.get(p.id) ?? null,
        createdAt: p.created_at,
      }));
    const balance = inv.total_amount - payments.reduce((sum, p) => sum + p.amount, 0);
    const today = todayIn();
    const overdue = inv.due_date !== null && inv.due_date < today && balance > 0;
    return {
      id: inv.id,
      studentId: inv.student_id,
      label: inv.label,
      totalAmount: inv.total_amount,
      status: inv.status,
      createdAt: inv.created_at,
      dueDate: inv.due_date,
      overdue,
      items,
      payments,
      balance,
    };
  });
}

/** Every invoice for one student, newest first. RLS scopes this to the admin's own school. */
export async function listInvoicesForStudent(studentId: string): Promise<InvoiceDetail[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("student_invoices")
    .select("id, student_id, label, total_amount, status, created_at, due_date")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return attachLines(supabase, data ?? []);
}

export interface OwnInvoice extends InvoiceDetail {
  studentName: string;
}

/** Every invoice across all of the signed-in guardian's linked children. */
export async function listOwnInvoices(): Promise<OwnInvoice[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("student_invoices")
    .select("id, student_id, label, total_amount, status, created_at, due_date, students!inner(full_name)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const detailed = await attachLines(supabase, data ?? []);
  return detailed.map((detail, i) => ({ ...detail, studentName: data![i].students.full_name }));
}

/** dueDate, if given, must be an ISO "YYYY-MM-DD" string -- validated by createInvoiceSchema before this is called. */
export async function createInvoice(studentId: string, label: string, dueDate: string | null = null) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_invoice", {
    p_student_id: studentId,
    p_label: label,
    p_due_date: dueDate ?? undefined,
  });
  if (error) throw error;
  return data;
}

export async function recordCashPayment(invoiceId: string, amount: number, note: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_cash_payment", {
    p_invoice_id: invoiceId,
    p_amount: amount,
    p_note: note,
  });
  if (error) throw error;
  return data;
}

export async function reversePayment(paymentId: string, reason: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reverse_payment", { p_payment_id: paymentId, p_reason: reason });
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------------
// Online payments (ERP Architecture §9.3, Phase 6). Order creation and
// signature verification live in lib/payments/razorpay.ts and the
// record_online_payment() database function respectively -- these two
// functions are just the data-access glue a parent-portal server action
// calls, same shape as every other function in this file.
// ---------------------------------------------------------------------------

/** One invoice, scoped to the signed-in guardian's own linked children via RLS. Null if not theirs (or not found). */
export async function getOwnInvoiceById(invoiceId: string): Promise<OwnInvoice | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("student_invoices")
    .select("id, student_id, label, total_amount, status, created_at, due_date, students!inner(full_name)")
    .eq("id", invoiceId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [detail] = await attachLines(supabase, [data]);
  return { ...detail, studentName: data.students.full_name };
}

/**
 * Records the Razorpay order this guardian just created against one of
 * their own invoices. expectedAmount is the amount Razorpay's order was
 * actually told to charge -- create_payment_order() recomputes the balance
 * itself and rejects (creating no row at all) if it disagrees, so a stale
 * real Razorpay order can never end up paired with a payment_orders row
 * for a different amount. See the 20261214000100 migration.
 */
export async function savePaymentOrder(invoiceId: string, gatewayOrderId: string, expectedAmount: number): Promise<{ amount: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_payment_order", {
    p_invoice_id: invoiceId,
    p_gateway_order_id: gatewayOrderId,
    p_expected_amount: expectedAmount,
  });
  if (error) throw error;
  return { amount: data.amount };
}

/** Verifies the gateway signature and records the payment -- see the 20261214000100 migration. */
export async function confirmOnlinePayment(f: { gatewayOrderId: string; gatewayPaymentId: string; gatewaySignature: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_online_payment", {
    p_gateway_order_id: f.gatewayOrderId,
    p_gateway_payment_id: f.gatewayPaymentId,
    p_gateway_signature: f.gatewaySignature,
  });
  if (error) throw error;
  return data;
}

/** Inserts a negative-amount fee_payments row plus its own fee_refunds audit row -- see the 20261203000300 migration. */
export async function recordRefund(invoiceId: string, amount: number, reason: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_refund", { p_invoice_id: invoiceId, p_amount: amount, p_reason: reason });
  if (error) throw error;
  return data;
}

// ---------------------------------------------------------------------------
// Fee concessions -- admin-managed config consumed by create_invoice() at
// creation time (see the 20261203000300 migration). Direct RLS writes, same
// risk class as fee_heads/fee_structures, not a security-definer function.
// ---------------------------------------------------------------------------

export interface FeeConcession {
  id: string;
  studentId: string;
  feeHeadId: string;
  feeHeadName: string;
  kind: "amount" | "percentage";
  value: number;
  reason: string;
  createdAt: string;
}

/** Active concessions for one student. RLS makes this admin-only. */
export async function listFeeConcessionsForStudent(studentId: string): Promise<FeeConcession[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fee_concessions")
    .select("id, student_id, fee_head_id, kind, value, reason, created_at, fee_heads!inner(name)")
    .eq("student_id", studentId)
    .eq("is_active", true)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((c) => ({
    id: c.id,
    studentId: c.student_id,
    feeHeadId: c.fee_head_id,
    feeHeadName: c.fee_heads.name,
    kind: c.kind,
    value: c.value,
    reason: c.reason,
    createdAt: c.created_at,
  }));
}

export async function createFeeConcession(schoolId: string, studentId: string, createdBy: string, input: ConcessionInput) {
  const supabase = await createClient();
  const { error } = await supabase.from("fee_concessions").insert({
    school_id: schoolId,
    student_id: studentId,
    fee_head_id: input.fee_head_id,
    kind: input.kind,
    value: input.value,
    reason: input.reason,
    created_by: createdBy,
  });
  if (error) throw error;
}

/** Deactivates rather than deletes, so past invoices' concession_id references stay intact. */
export async function removeFeeConcession(concessionId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("fee_concessions").update({ is_active: false }).eq("id", concessionId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Settings: the fee catalog and per-class pricing. Admin-managed config, not
// the ledger -- see the 20261120000200 migration's grant comment.
// ---------------------------------------------------------------------------

export interface FeeHeadOption {
  id: string;
  name: string;
  nameHi: string | null;
}

export async function listFeeHeads(): Promise<FeeHeadOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("fee_heads").select("id, name, name_hi").order("name");
  if (error) throw error;
  return data.map((h) => ({ id: h.id, name: h.name, nameHi: h.name_hi }));
}

export interface FeeStructureEntry {
  id: string;
  classId: string;
  feeHeadId: string;
  feeHeadName: string;
  amount: number;
}

/** Every priced fee head, per class, for one academic year. */
export async function listFeeStructures(yearId: string): Promise<FeeStructureEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fee_structures")
    .select("id, class_id, fee_head_id, amount, fee_heads!inner(name)")
    .eq("academic_year_id", yearId);
  if (error) throw error;
  return data.map((r) => ({ id: r.id, classId: r.class_id, feeHeadId: r.fee_head_id, feeHeadName: r.fee_heads.name, amount: r.amount }));
}

export interface LateFeePolicy {
  percentage: number;
  graceDays: number;
}

/** School-wide; see 20261206000100_late_fee_calculation.sql. 0% means off. */
export async function getLateFeePolicy(schoolId: string): Promise<LateFeePolicy> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("schools")
    .select("late_fee_percentage, late_fee_grace_days")
    .eq("id", schoolId)
    .single();
  if (error) throw error;
  return { percentage: data.late_fee_percentage, graceDays: data.late_fee_grace_days };
}

// ---------------------------------------------------------------------------
// Reports (admin-only; docs/ERP_ARCHITECTURE.md §18 step 7). Both reports
// read student_invoices/fee_payments directly -- same RLS-scoped tables
// listInvoicesForStudent already reads, just sliced a different way.
// ---------------------------------------------------------------------------

export interface CollectionEntry {
  id: string;
  createdAt: string;
  studentId: string;
  studentName: string;
  sectionLabel: string;
  method: PaymentMethod;
  amount: number; // signed; negative = a reversal
  receivedByName: string | null;
  note: string | null;
}

export interface CollectionReport {
  entries: CollectionEntry[];
  totals: { cash: number; online: number; reversed: number; net: number };
}

/** Every fee payment and reversal recorded in [fromDate, toDate], school-local dates, inclusive. */
export async function getCollectionReport(fromDate: string, toDate: string): Promise<CollectionReport> {
  const supabase = await createClient();
  const { data: payments, error } = await supabase
    .from("fee_payments")
    .select("id, invoice_id, amount, method, note, created_at, profiles:received_by(full_name)")
    .gte("created_at", `${fromDate}T00:00:00+05:30`)
    .lte("created_at", `${toDate}T23:59:59.999+05:30`)
    .order("created_at", { ascending: false });
  if (error) throw error;
  if (!payments || payments.length === 0) {
    return { entries: [], totals: { cash: 0, online: 0, reversed: 0, net: 0 } };
  }

  const invoiceIds = [...new Set(payments.map((p) => p.invoice_id))];
  const { data: invoices, error: invoicesError } = await supabase
    .from("student_invoices")
    .select("id, student_id")
    .in("id", invoiceIds);
  if (invoicesError) throw invoicesError;
  const invoiceToStudent = new Map(invoices.map((i) => [i.id, i.student_id]));

  const studentIds = [...new Set(invoices.map((i) => i.student_id))];
  const { data: students, error: studentsError } = studentIds.length
    ? await supabase
        .from("students")
        .select("id, full_name, sections!inner(name, classes!inner(name))")
        .in("id", studentIds)
    : { data: [], error: null };
  if (studentsError) throw studentsError;
  const studentById = new Map((students ?? []).map((s) => [s.id, s]));

  const entries: CollectionEntry[] = payments.map((p) => {
    const studentId = invoiceToStudent.get(p.invoice_id) ?? "";
    const student = studentById.get(studentId);
    return {
      id: p.id,
      createdAt: p.created_at,
      studentId,
      studentName: student?.full_name ?? "Unknown",
      sectionLabel: student ? `${student.sections.classes.name} – ${student.sections.name}` : "—",
      method: p.method,
      amount: p.amount,
      receivedByName: p.profiles?.full_name ?? null,
      note: p.note,
    };
  });

  const totals = entries.reduce(
    (acc, e) => {
      if (e.amount < 0) acc.reversed += e.amount;
      else if (e.method === "cash") acc.cash += e.amount;
      else acc.online += e.amount;
      return acc;
    },
    { cash: 0, online: 0, reversed: 0, net: 0 },
  );
  totals.net = totals.cash + totals.online + totals.reversed;

  return { entries, totals };
}

export interface DueRow {
  invoiceId: string;
  studentId: string;
  studentName: string;
  rollNo: number | null;
  sectionLabel: string;
  classSortOrder: number;
  label: string;
  totalAmount: number;
  balance: number;
  dueDate: string | null;
  overdue: boolean;
}

export interface OutstandingReport {
  rows: DueRow[];
  total: number;
}

/** Every invoice with a balance still owed, for one academic year -- excludes paid and waived invoices. */
export async function getOutstandingReport(yearId: string): Promise<OutstandingReport> {
  const supabase = await createClient();
  const { data: invoices, error } = await supabase
    .from("student_invoices")
    .select("id, student_id, label, total_amount, due_date")
    .eq("academic_year_id", yearId)
    .in("status", ["unpaid", "partial"]);
  if (error) throw error;
  if (!invoices || invoices.length === 0) return { rows: [], total: 0 };

  const invoiceIds = invoices.map((i) => i.id);
  const { data: payments, error: paymentsError } = await supabase
    .from("fee_payments")
    .select("invoice_id, amount")
    .in("invoice_id", invoiceIds);
  if (paymentsError) throw paymentsError;
  const paidByInvoice = new Map<string, number>();
  for (const p of payments ?? []) paidByInvoice.set(p.invoice_id, (paidByInvoice.get(p.invoice_id) ?? 0) + p.amount);

  const studentIds = [...new Set(invoices.map((i) => i.student_id))];
  const { data: students, error: studentsError } = await supabase
    .from("students")
    .select("id, full_name, roll_no, sections!inner(name, classes!inner(name, sort_order))")
    .in("id", studentIds);
  if (studentsError) throw studentsError;
  const studentById = new Map(students.map((s) => [s.id, s]));
  const today = todayIn();

  const rows: DueRow[] = invoices
    .map((inv) => {
      const student = studentById.get(inv.student_id);
      const balance = inv.total_amount - (paidByInvoice.get(inv.id) ?? 0);
      return {
        invoiceId: inv.id,
        studentId: inv.student_id,
        studentName: student?.full_name ?? "Unknown",
        rollNo: student?.roll_no ?? null,
        sectionLabel: student ? `${student.sections.classes.name} – ${student.sections.name}` : "—",
        classSortOrder: student?.sections.classes.sort_order ?? 0,
        label: inv.label,
        totalAmount: inv.total_amount,
        balance,
        dueDate: inv.due_date,
        overdue: inv.due_date !== null && inv.due_date < today && balance > 0,
      };
    })
    .filter((r) => r.balance > 0)
    .sort(
      (a, b) =>
        a.classSortOrder - b.classSortOrder || (a.rollNo ?? Number.MAX_SAFE_INTEGER) - (b.rollNo ?? Number.MAX_SAFE_INTEGER) || a.studentName.localeCompare(b.studentName),
    );

  const total = rows.reduce((sum, r) => sum + r.balance, 0);
  return { rows, total };
}
