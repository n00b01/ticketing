import "server-only";
import { normalisePhone } from "@/lib/contestant-rules";

type DarajaConfig = {
  baseUrl: string;
  consumerKey: string;
  consumerSecret: string;
  shortcode: string;
  businessShortcode: string;
  passkey: string;
  callbackUrl: string;
  transactionType: "CustomerPayBillOnline" | "CustomerBuyGoodsOnline";
};

type StkPushResponse = {
  ResponseCode?: string;
  ResponseDescription?: string;
  errorCode?: string;
  errorMessage?: string;
  CheckoutRequestID?: string;
  MerchantRequestID?: string;
  CustomerMessage?: string;
};

type DarajaQueryResponse = {
  ResponseCode?: string;
  ResultCode?: number | string;
  CheckoutRequestID?: string;
};

export class DarajaInitiationError extends Error {
  constructor(message: string, readonly paymentMayHaveStarted: boolean) {
    super(message);
    this.name = "DarajaInitiationError";
  }
}

let cachedToken: { value: string; expiresAt: number } | null = null;

function getConfig(): DarajaConfig {
  const environment = process.env.DARAJA_ENV?.trim().toLowerCase() || "sandbox";
  if (environment !== "sandbox" && environment !== "production") {
    throw new Error("DARAJA_ENV must be sandbox or production");
  }
  const consumerKey = process.env.DARAJA_CONSUMER_KEY?.trim();
  const consumerSecret = process.env.DARAJA_CONSUMER_SECRET?.trim();
  const shortcode = process.env.DARAJA_SHORTCODE?.trim();
  const businessShortcode = process.env.DARAJA_BUSINESS_SHORTCODE?.trim() || shortcode;
  const passkey = process.env.DARAJA_PASSKEY?.trim();
  const callbackUrl = process.env.DARAJA_CALLBACK_URL?.trim();
  const transactionType = process.env.DARAJA_TRANSACTION_TYPE?.trim() || "CustomerPayBillOnline";
  if (!consumerKey || !consumerSecret || !shortcode || !businessShortcode || !passkey || !callbackUrl) {
    throw new Error("Daraja credentials and callback URL must be configured on the server");
  }
  let callback: URL;
  try {
    callback = new URL(callbackUrl);
  } catch {
    throw new Error("DARAJA_CALLBACK_URL must be a valid HTTPS URL");
  }
  if (callback.protocol !== "https:") throw new Error("DARAJA_CALLBACK_URL must use HTTPS");
  if (transactionType !== "CustomerPayBillOnline" && transactionType !== "CustomerBuyGoodsOnline") {
    throw new Error("DARAJA_TRANSACTION_TYPE must be CustomerPayBillOnline or CustomerBuyGoodsOnline");
  }

  return {
    baseUrl:
      environment === "production"
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke",
    consumerKey,
    consumerSecret,
    shortcode,
    businessShortcode,
    passkey,
    callbackUrl,
    transactionType,
  };
}

async function responseJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Daraja returned an invalid response");
  }
}

async function getAccessToken(config: DarajaConfig): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) return cachedToken.value;

  const basic = Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString("base64");
  const response = await fetch(`${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${basic}` },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const body = await responseJson<{ access_token?: string; expires_in?: string }>(response);
  if (!response.ok || !body.access_token) throw new Error("Daraja authentication failed");
  const lifetime = Math.max(60, Number(body.expires_in) || 3599) * 1000;
  cachedToken = { value: body.access_token, expiresAt: Date.now() + lifetime };
  return body.access_token;
}

function darajaTimestamp(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("year")}${values.get("month")}${values.get("day")}${values.get("hour")}${values.get("minute")}${values.get("second")}`;
}

function stkPassword(config: DarajaConfig, timestamp: string): string {
  return Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString("base64");
}

export async function initiateDarajaStkPush(input: {
  transactionId: string;
  phone: string;
  amount: number;
  type: "ticket" | "vote";
}): Promise<{ checkoutRequestId: string; merchantRequestId: string }> {
  const config = getConfig();
  const phone = normalisePhone(input.phone);
  if (!phone) throw new Error("Invalid Kenyan mobile number");
  if (!Number.isSafeInteger(input.amount) || input.amount < 1) {
    throw new Error("Payment amount must be a positive whole number of Kenyan shillings");
  }

  let token: string;
  try {
    token = await getAccessToken(config);
  } catch {
    throw new DarajaInitiationError("Daraja authentication failed", false);
  }
  const timestamp = darajaTimestamp();
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        BusinessShortCode: config.businessShortcode,
        Password: stkPassword({ ...config, shortcode: config.businessShortcode }, timestamp),
        Timestamp: timestamp,
        TransactionType: config.transactionType,
        Amount: input.amount,
        PartyA: phone,
        PartyB: config.shortcode,
        PhoneNumber: phone,
        CallBackURL: config.callbackUrl,
        AccountReference: input.transactionId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12),
        TransactionDesc: input.type === "ticket" ? "CrownHub ticket" : "CrownHub votes",
      }),
    });
  } catch {
    // A network timeout may happen after Safaricom has accepted the request.
    throw new DarajaInitiationError("Daraja response was interrupted", true);
  }
  let body: StkPushResponse;
  try {
    body = await responseJson<StkPushResponse>(response);
  } catch {
    throw new DarajaInitiationError("Daraja returned an unreadable response", true);
  }
  if (!response.ok || body.ResponseCode !== "0") {
    console.error("Daraja declined STK Push", {
      status: response.status,
      responseCode: body.ResponseCode ?? body.errorCode ?? "unknown",
      description:
        body.ResponseDescription ?? body.errorMessage ?? "No response description",
    });
    throw new DarajaInitiationError(
      "Daraja declined the M-Pesa payment request",
      response.status >= 500
    );
  }
  if (!body.CheckoutRequestID || !body.MerchantRequestID) {
    throw new DarajaInitiationError("Daraja did not return checkout references", true);
  }
  return {
    checkoutRequestId: body.CheckoutRequestID,
    merchantRequestId: body.MerchantRequestID,
  };
}

export async function queryDarajaCheckoutStatus(
  checkoutRequestId: string
): Promise<"success" | "failed" | "pending"> {
  const config = getConfig();
  const token = await getAccessToken(config);
  const timestamp = darajaTimestamp();
  const response = await fetch(`${config.baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      BusinessShortCode: config.businessShortcode,
      Password: stkPassword({ ...config, shortcode: config.businessShortcode }, timestamp),
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId,
    }),
  });
  const body = await responseJson<DarajaQueryResponse>(response);
  if (!response.ok || body.ResponseCode !== "0" || body.CheckoutRequestID !== checkoutRequestId) {
    return "pending";
  }
  if (body.ResultCode === undefined || body.ResultCode === null) return "pending";
  return String(body.ResultCode) === "0" ? "success" : "failed";
}

export async function verifyDarajaCheckout(checkoutRequestId: string): Promise<boolean> {
  return (await queryDarajaCheckoutStatus(checkoutRequestId)) === "success";
}
