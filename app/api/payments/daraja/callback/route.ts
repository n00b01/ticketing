import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { fulfilTransaction } from "@/lib/payments";
import { queryDarajaCheckoutStatus } from "@/lib/daraja";
import { matchesConfirmedPayment } from "@/lib/payment-rules";

type CallbackItem = { Name?: string; Value?: unknown };
type DarajaCallback = {
  Body?: {
    stkCallback?: {
      MerchantRequestID?: string;
      CheckoutRequestID?: string;
      ResultCode?: number | string;
      ResultDesc?: string;
      CallbackMetadata?: { Item?: CallbackItem[] };
    };
  };
};

const callbackAck = () => NextResponse.json({ ResultCode: 0, ResultDesc: "Accepted" });

export async function POST(req: Request) {
  const callback = (await req.json().catch(() => null)) as DarajaCallback | null;
  const stk = callback?.Body?.stkCallback;
  const checkoutRequestId = stk?.CheckoutRequestID;
  const merchantRequestId = stk?.MerchantRequestID;
  if (
    !checkoutRequestId ||
    !merchantRequestId ||
    stk?.ResultCode === undefined ||
    !Number.isInteger(Number(stk.ResultCode))
  ) {
    console.error("Rejected malformed Daraja callback");
    return NextResponse.json({ error: "Invalid callback" }, { status: 400 });
  }

  console.info("Received Daraja STK callback", {
    checkoutRequestId,
    merchantRequestId,
    resultCode: Number(stk.ResultCode),
    resultDescription: stk.ResultDesc ?? "No description",
  });

  const { data: tx, error: lookupError } = await supabaseAdmin
    .from("transactions")
    .select("id, event_id, type, quantity, amount, phone, contestant_id, status, provider_ref")
    .eq("provider_ref", checkoutRequestId)
    .maybeSingle();
  if (lookupError) {
    console.error("Could not match Daraja callback to a transaction");
    return NextResponse.json({ error: "Retry callback" }, { status: 503 });
  }
  if (!tx) {
    console.error("Daraja callback did not match a transaction");
    return NextResponse.json({ error: "Retry callback" }, { status: 503 });
  }
  if (tx.status === "completed") return callbackAck();
  if (tx.status !== "pending") return callbackAck();

  let darajaStatus: "success" | "failed" | "pending";
  try {
    darajaStatus = await queryDarajaCheckoutStatus(checkoutRequestId);
  } catch {
    console.error("Could not verify Daraja callback status", tx.id);
    return NextResponse.json({ error: "Retry callback" }, { status: 503 });
  }
  if (darajaStatus === "pending") {
    return NextResponse.json({ error: "Payment is not final yet" }, { status: 503 });
  }

  if (Number(stk.ResultCode) !== 0) {
    if (darajaStatus !== "failed") return callbackAck();
    const { error } = await supabaseAdmin
      .from("transactions")
      .update({
        status: "failed",
        failure_reason: `Daraja ${Number(stk.ResultCode)}: ${stk.ResultDesc ?? "Payment was declined or cancelled"}`,
      })
      .eq("id", tx.id)
      .eq("status", "pending");
    if (error) {
      console.error("Could not record failed Daraja callback", tx.id);
      return NextResponse.json({ error: "Retry callback" }, { status: 503 });
    }
    return callbackAck();
  }

  const metadata = stk.CallbackMetadata?.Item ?? [];
  const value = (name: string) => metadata.find((item) => item.Name === name)?.Value;
  const callbackAmount = Number(value("Amount"));
  const receipt = value("MpesaReceiptNumber");
  const callbackPhoneValue = value("PhoneNumber");
  if (
    darajaStatus !== "success" ||
    typeof receipt !== "string" ||
    !matchesConfirmedPayment({
      storedCheckoutRequestId: tx.provider_ref,
      callbackCheckoutRequestId: checkoutRequestId,
      expectedAmount: Number(tx.amount),
      callbackAmount,
      expectedPhone: String(tx.phone),
      callbackPhone: String(callbackPhoneValue ?? ""),
      receipt,
    })
  ) {
    console.error("Daraja callback did not match the stored order", tx.id);
    return callbackAck();
  }

  if (tx.type === "vote") {
    const { data: contestant, error } = await supabaseAdmin
      .from("contestants")
      .select("id")
      .eq("id", tx.contestant_id)
      .eq("event_id", tx.event_id)
      .eq("status", "approved")
      .maybeSingle();
    if (error) {
      console.error("Could not recheck voting eligibility", tx.id);
      return NextResponse.json({ error: "Retry callback" }, { status: 503 });
    }
    if (!contestant) {
      console.error("Paid vote is no longer eligible and needs reconciliation", tx.id);
      return callbackAck();
    }
  }

  try {
    const fulfilled = await fulfilTransaction(tx.id, receipt.trim());
    if (fulfilled) return callbackAck();
  } catch {
    console.error("Transaction fulfillment failed", tx.id);
    return NextResponse.json({ error: "Retry callback" }, { status: 503 });
  }

  const { data: latest, error: statusError } = await supabaseAdmin
    .from("transactions")
    .select("status")
    .eq("id", tx.id)
    .maybeSingle();
  if (!statusError && latest?.status === "completed") return callbackAck();
  console.error("Transaction was not fulfilled", tx.id);
  return NextResponse.json({ error: "Retry callback" }, { status: 503 });
}
