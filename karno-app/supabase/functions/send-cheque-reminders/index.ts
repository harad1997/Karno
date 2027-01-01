import { createClient } from "npm:@supabase/supabase-js@2";
import { send } from "jsr:@daaku/webpush@0.2.0";

const VAPID_PUBLIC_KEY = "BHbLX9HHK6Qt5XM-90rUd-SRb4RC8yRxnKFVOu9LSfg_Slhzr4ct6j6rnhpR-akh1kcrGfFXI02NjK6mPJd2KJs";
const VAPID_SUBJECT = "https://github.com/harad1997/Karno";

function tehranDate(offsetDays = 0) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  const date = new Date(Date.UTC(year, month - 1, day + offsetDays));
  return date.toISOString().slice(0, 10);
}

function faMoney(value: number) {
  return new Intl.NumberFormat("fa-IR").format(Math.round(value || 0));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const expectedSecretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
  const serviceKey = expectedSecretKeys.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  if (!serviceKey || !supabaseUrl) return Response.json({ error: "Server credentials are not configured" }, { status: 500 });

  const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: cronSecret, error: cronSecretError } = await supabase.rpc("read_karno_push_secret", { secret_name: "push_cron_secret" });
  if (cronSecretError || !cronSecret || req.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { data: privateJwkText, error: keyError } = await supabase.rpc("read_karno_push_secret", { secret_name: "webpush_vapid_private_jwk" });
  if (keyError || !privateJwkText) return Response.json({ error: "VAPID private key is not configured" }, { status: 500 });

  const today = tehranDate(0);
  const tomorrow = tehranDate(1);
  const { data: payments, error: paymentsError } = await supabase
    .from("payments")
    .select("id, workspace_id, contact_id, direction, amount, cheque_due_date")
    .eq("payment_method", "cheque")
    .eq("cheque_status", "pending")
    .not("cheque_due_date", "is", null)
    .lte("cheque_due_date", tomorrow);
  if (paymentsError) return Response.json({ error: paymentsError.message }, { status: 500 });
  if (!payments?.length) return Response.json({ sent: 0, date: today });

  const workspaceIds = [...new Set(payments.map((p) => p.workspace_id))];
  const contactIds = [...new Set(payments.map((p) => p.contact_id).filter(Boolean))];
  const [{ data: subscriptions, error: subscriptionsError }, { data: contacts }] = await Promise.all([
    supabase.from("push_subscriptions").select("id, workspace_id, endpoint, subscription").in("workspace_id", workspaceIds),
    contactIds.length ? supabase.from("contacts").select("id, name").in("id", contactIds) : Promise.resolve({ data: [] }),
  ]);
  if (subscriptionsError) return Response.json({ error: subscriptionsError.message }, { status: 500 });
  if (!subscriptions?.length) return Response.json({ sent: 0, date: today, reason: "No subscribed devices" });

  const contactNames = new Map((contacts || []).map((c) => [c.id, c.name]));
  const vapid = JSON.parse(privateJwkText);
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const payment of payments) {
    const due = payment.cheque_due_date;
    const reminderType = due === tomorrow ? "tomorrow" : due === today ? "today" : "overdue";
    const person = contactNames.get(payment.contact_id) || "طرف حساب";
    const direction = payment.direction === "received" ? "دریافتی از" : "پرداختی به";
    const title = reminderType === "tomorrow" ? "یادآوری سررسید چک فردا" : reminderType === "today" ? "امروز موعد چک است" : "چک سررسید گذشته";
    const when = reminderType === "tomorrow" ? "فردا سررسید می‌شود" : reminderType === "today" ? "امروز سررسید می‌شود" : "از تاریخ سررسید آن گذشته است";
    const body = `چک ${direction} ${person} به مبلغ ${faMoney(payment.amount)} تومان ${when}.`;

    for (const sub of subscriptions.filter((item) => item.workspace_id === payment.workspace_id)) {
      const { data: existing } = await supabase.from("push_delivery_log")
        .select("id").eq("payment_id", payment.id).eq("subscription_id", sub.id)
        .eq("reminder_type", reminderType).eq("reminder_date", today).maybeSingle();
      if (existing) { skipped++; continue; }

      try {
        await send(sub.subscription, JSON.stringify({
          title, body, tag: `cheque-${payment.id}-${today}`, url: "/finance",
        }), { vapid, subscriber: VAPID_SUBJECT, ttl: 60 * 60 * 24 });
        const { error: logError } = await supabase.from("push_delivery_log").insert({
          payment_id: payment.id, subscription_id: sub.id,
          reminder_type: reminderType, reminder_date: today,
        });
        if (logError) throw logError;
        sent++;
      } catch (error) {
        const statusCode = Number((error as { statusCode?: number })?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", sub.id);
        }
        failed++;
      }
    }
  }

  return Response.json({ sent, skipped, failed, date: today });
});