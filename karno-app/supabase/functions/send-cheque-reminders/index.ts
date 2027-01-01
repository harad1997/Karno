import { createClient } from "npm:@supabase/supabase-js@2";
import { ApplicationServer, importVapidKeys, exportApplicationServerKey } from "jsr:@negrel/webpush@0.5.0";

if (typeof (Uint8Array as unknown as { fromBase64?: unknown }).fromBase64 !== "function") {
  Object.defineProperty(Uint8Array, "fromBase64", {
    configurable: true,
    value: (input: string) => {
      const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
      const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
      const binary = atob(padded);
      return Uint8Array.from(binary, (char) => char.charCodeAt(0));
    },
  });
}


if (typeof (Uint8Array.prototype as unknown as { toBase64?: unknown }).toBase64 !== "function") {
  Object.defineProperty(Uint8Array.prototype, "toBase64", {
    configurable: true,
    value: function(options?: { alphabet?: string; omitPadding?: boolean }) {
      const bytes = this as Uint8Array;
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      let encoded = btoa(binary);
      if (options?.alphabet === "base64url") encoded = encoded.replace(/\\+/g, "-").replace(/\\//g, "_");
      if (options?.omitPadding) encoded = encoded.replace(/=+$/g, "");
      return encoded;
    },
  });
}

const VAPID_PUBLIC_KEY = "BHbLX9HHK6Qt5XM-90rUd-SRb4RC8yRxnKFVOu9LSfg_Slhzr4ct6j6rnhpR-akh1kcrGfFXI02NjK6mPJd2KJs";
const VAPID_SUBJECT = "https://github.com/harad1997/Karno";

function tehranDate(offsetDays = 0) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  return new Date(Date.UTC(year, month - 1, day + offsetDays)).toISOString().slice(0, 10);
}
function faMoney(value: number) { return new Intl.NumberFormat("fa-IR").format(Math.round(value || 0)); }

Deno.serve(async (req) => {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const expectedSecretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
  const serviceKey = expectedSecretKeys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  if (!serviceKey || !supabaseUrl) return Response.json({ error: "Server credentials are not configured" }, { status: 500 });
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cronSecret, error: cronSecretError } = await supabase.rpc("read_karno_push_secret", { secret_name: "push_cron_secret" });
  if (cronSecretError || !cronSecret || req.headers.get("authorization") !== `Bearer ${cronSecret}`) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { data: privateJwkText, error: keyError } = await supabase.rpc("read_karno_push_secret", { secret_name: "webpush_vapid_private_jwk" });
  if (keyError || !privateJwkText) return Response.json({ error: "VAPID private key is not configured" }, { status: 500 });

  const requestBody = await req.json().catch(() => ({}));
  const forceTest = requestBody?.force_test === true;
  const today = tehranDate(0), tomorrow = tehranDate(1);
  const { data: payments, error: paymentsError } = await supabase.from("payments")
    .select("id, workspace_id, contact_id, direction, amount, cheque_due_date")
    .eq("payment_method", "cheque").eq("cheque_status", "pending")
    .not("cheque_due_date", "is", null).lte("cheque_due_date", tomorrow);
  if (paymentsError) return Response.json({ error: paymentsError.message }, { status: 500 });
  const { data: installments, error: installmentsError } = await supabase.from("order_installments")
    .select("id, workspace_id, contact_id, direction, amount, due_date")
    .eq("status", "scheduled").lte("due_date", tomorrow);
  if (installmentsError) return Response.json({ error: installmentsError.message }, { status: 500 });
  const dueInstallments = forceTest ? [] : (installments || []);
  if (!payments?.length && !dueInstallments.length) return Response.json({ sent: 0, date: today, reason: "No due cheques or installments" });

  const installmentIds = dueInstallments.map(item => item.id);
  const [{ data: subscriptions, error: subscriptionsError }, { data: contacts }, { data: installmentPayments, error: installmentPaymentsError }] = await Promise.all([
    supabase.from("push_subscriptions").select("id, workspace_id, endpoint, subscription")
      .in("workspace_id", [...new Set([...(payments || []).map(p => p.workspace_id), ...dueInstallments.map(p => p.workspace_id)])]),
    [...(payments || []).map(p => p.contact_id), ...dueInstallments.map(p => p.contact_id)].filter(Boolean).length
      ? supabase.from("contacts").select("id, name").in("id", [...new Set([...(payments || []).map(p => p.contact_id), ...dueInstallments.map(p => p.contact_id)].filter(Boolean))])
      : Promise.resolve({ data: [] }),
    installmentIds.length ? supabase.from("payments").select("installment_id, direction, amount").in("installment_id", installmentIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (subscriptionsError) return Response.json({ error: subscriptionsError.message }, { status: 500 });
  if (installmentPaymentsError) return Response.json({ error: installmentPaymentsError.message }, { status: 500 });
  if (!subscriptions?.length) return Response.json({ sent: 0, date: today, reason: "No subscribed devices" });

  const contactNames = new Map((contacts || []).map(c => [c.id, c.name]));
  const privateKey = JSON.parse(privateJwkText);
  const publicKey = { kty: privateKey.kty, crv: privateKey.crv, x: privateKey.x, y: privateKey.y, ext: true, key_ops: ["verify"] };
  const vapidKeys = await importVapidKeys({ privateKey, publicKey });
  const derivedPublicKey = await exportApplicationServerKey(vapidKeys);
  if (derivedPublicKey !== VAPID_PUBLIC_KEY) {
    return Response.json({ error: "VAPID key pair does not match the key used by subscribed devices" }, { status: 500 });
  }
  const appServer = await ApplicationServer.new({ contactInformation: VAPID_SUBJECT, vapidKeys });
  let sent = 0, skipped = 0, failed = 0;
  const failures: Array<{paymentId:string; statusCode:number; message:string}> = [];

  for (const payment of (payments || [])) {
    const due = payment.cheque_due_date;
    const reminderType = due === tomorrow ? "tomorrow" : due === today ? "today" : "overdue";
    const person = contactNames.get(payment.contact_id) || "طرف حساب";
    const direction = payment.direction === "received" ? "دریافتی از" : "پرداختی به";
    const title = forceTest ? "تست اعلان کارنو" : reminderType === "tomorrow" ? "یادآوری سررسید چک فردا" : reminderType === "today" ? "امروز موعد چک است" : "چک سررسید گذشته";
    const when = reminderType === "tomorrow" ? "فردا سررسید می‌شود" : reminderType === "today" ? "امروز سررسید می‌شود" : "از تاریخ سررسید آن گذشته است";
    const body = `چک ${direction} ${person} به مبلغ ${faMoney(payment.amount)} تومان ${when}.`;

    for (const sub of subscriptions.filter(item => item.workspace_id === payment.workspace_id)) {
      const { data: existing } = await supabase.from("push_delivery_log").select("id")
        .eq("payment_id", payment.id).eq("subscription_id", sub.id)
        .eq("reminder_type", reminderType).eq("reminder_date", today).maybeSingle();
      if (existing && !forceTest) { skipped++; continue; }
      try {
        const subscriber = appServer.subscribe(sub.subscription);
        await subscriber.pushTextMessage(JSON.stringify({ title, body: forceTest ? `پیام آزمایشی: ${body}` : body, tag: forceTest ? `cheque-test-${payment.id}-${Date.now()}` : `cheque-${payment.id}-${today}`, url: "/finance" }), { ttl: 86400 });
        if (!forceTest) {
          const { error: logError } = await supabase.from("push_delivery_log").insert({
            payment_id: payment.id, subscription_id: sub.id, reminder_type: reminderType, reminder_date: today,
          });
          if (logError) throw logError;
        }
        sent++;
      } catch (error) {
        const statusCode = Number((error as {statusCode?:number})?.statusCode || 0);
        const message = error instanceof Error ? error.message : String(error);
        console.error("CHEQUE_PUSH_SEND_FAILED", { paymentId: payment.id, statusCode, message });
        failures.push({ paymentId: payment.id, statusCode, message });
        if (statusCode === 404 || statusCode === 410) await supabase.from("push_subscriptions").delete().eq("id", sub.id);
        failed++;
      }
    }
  }

  const installmentPaid = new Map<string, number>();
  for (const payment of (installmentPayments || [])) {
    if (!payment.installment_id) continue;
    const key = `${payment.installment_id}:${payment.direction}`;
    installmentPaid.set(key, (installmentPaid.get(key) || 0) + Number(payment.amount || 0));
  }
  for (const installment of dueInstallments) {
    const paidKey = `${installment.id}:${installment.direction}`;
    const remaining = Math.max(0, Number(installment.amount) - (installmentPaid.get(paidKey) || 0));
    if (remaining <= 0) continue;
    const due = installment.due_date;
    const reminderType = due === tomorrow ? "tomorrow" : due === today ? "today" : "overdue";
    const person = contactNames.get(installment.contact_id) || "مشتری";
    const direction = installment.direction === "received" ? "از" : "به";
    const title = reminderType === "tomorrow" ? "یادآوری قسط فردا" : reminderType === "today" ? "موعد پرداخت قسط امروز است" : "قسط سررسید گذشته";
    const when = reminderType === "tomorrow" ? "فردا سررسید می‌شود" : reminderType === "today" ? "امروز سررسید می‌شود" : "از تاریخ سررسید آن گذشته است";
    const body = `قسط ${direction} ${person} با مانده ${faMoney(remaining)} تومان ${when}.`;
    for (const sub of subscriptions.filter(item => item.workspace_id === installment.workspace_id)) {
      const { data: existing } = await supabase.from("installment_push_delivery_log").select("id")
        .eq("installment_id", installment.id).eq("subscription_id", sub.id)
        .eq("reminder_type", reminderType).eq("reminder_date", today).maybeSingle();
      if (existing) { skipped++; continue; }
      try {
        const subscriber = appServer.subscribe(sub.subscription);
        await subscriber.pushTextMessage(JSON.stringify({
          title, body, tag: `installment-${installment.id}-${today}`, url: "/finance",
        }), { ttl: 86400 });
        const { error: logError } = await supabase.from("installment_push_delivery_log").insert({
          installment_id: installment.id, subscription_id: sub.id,
          reminder_type: reminderType, reminder_date: today,
        });
        if (logError) throw logError;
        sent++;
      } catch (error) {
        const statusCode = Number((error as {statusCode?:number})?.statusCode || 0);
        const message = error instanceof Error ? error.message : String(error);
        console.error("INSTALLMENT_PUSH_SEND_FAILED", { installmentId: installment.id, statusCode, message });
        failures.push({ paymentId: installment.id, statusCode, message });
        if (statusCode === 404 || statusCode === 410) await supabase.from("push_subscriptions").delete().eq("id", sub.id);
        failed++;
      }
    }
  }
  return Response.json({ sent, skipped, failed, failures, date: today, payments: (payments || []).length, installments: dueInstallments.length, subscriptions: subscriptions.length });
});