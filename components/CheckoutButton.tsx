"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { createRecoveryToken } from "@/lib/ticket-recovery-client";
import { AUTO_TICKET_POLL_WINDOW_MS, isCompleteTicketBundle, ticketPollDelayMs } from "@/lib/ticket-recovery-rules";
import TicketRecoveryCode from "@/components/TicketRecoveryCode";

function retryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const retryAt = Date.parse(value);
  return Number.isNaN(retryAt) ? null : Math.max(0, retryAt - Date.now());
}

function retryWaitLabel(milliseconds: number): string {
  const seconds = Math.ceil(milliseconds / 1000);
  const minutesPart = Math.floor(seconds / 60);
  const secondsPart = seconds % 60;
  return `${minutesPart}:${String(secondsPart).padStart(2, "0")}`;
}

type Props = {
  eventId: string;
  type: "ticket" | "vote";
  unitPrice: number;
  label: string;
  className?: string;
  contestantId?: string;
  contestantName?: string;
};

async function downloadTicketSheet(container: HTMLElement, ticketCodes: string[]) {
  const qrCodes = Array.from(container.querySelectorAll("svg"));
  if (!ticketCodes.length || qrCodes.length !== ticketCodes.length) {
    throw new Error("Ticket QR codes are not ready to download");
  }

  const images = await Promise.all(
    qrCodes.map(async (svg) => {
      const url = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(svg)], {
          type: "image/svg+xml;charset=utf-8",
        })
      );
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      } finally {
        URL.revokeObjectURL(url);
      }
    })
  );

  const cardHeight = 240;
  const canvas = document.createElement("canvas");
  canvas.width = 680;
  canvas.height = cardHeight * ticketCodes.length;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare ticket image");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  images.forEach((image, index) => {
    const top = index * cardHeight;
    context.strokeStyle = "#e4e4e7";
    context.lineWidth = 2;
    context.strokeRect(12, top + 12, canvas.width - 24, cardHeight - 24);
    context.imageSmoothingEnabled = false;
    context.drawImage(image, 30, top + 30, 180, 180);
    context.fillStyle = "#18181b";
    context.font = "bold 22px Arial, sans-serif";
    context.fillText(`CrownHub ticket ${index + 1}`, 240, top + 82);
    context.font = "15px Arial, sans-serif";
    context.fillText("Show this QR code at the entrance", 240, top + 116);
    context.font = "13px monospace";
    context.fillText(ticketCodes[index], 240, top + 151, 400);
  });

  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not create ticket image"));
    }, "image/png");
  });
  const downloadUrl = URL.createObjectURL(png);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = ticketCodes.length === 1 ? "crownhub-ticket.png" : "crownhub-tickets.png";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
}

export default function CheckoutButton(p: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState<"form" | "waiting" | "done">("form");
  const [error, setError] = useState("");
  const [tickets, setTickets] = useState<string[]>([]);
  const [pendingTransactionId, setPendingTransactionId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState("");
  const qrContainerRef = useRef<HTMLDivElement>(null);
  const autoDownloadKeyRef = useRef("");
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recoveryRetryMs, setRecoveryRetryMs] = useState<number | null>(null);
  const mountedRef = useRef(false);
  const pollingRef = useRef(false);
  const retryTimeoutRef = useRef<number | null>(null);
  const retryIntervalRef = useRef<number | null>(null);
  const pollTimeoutRef = useRef<number | null>(null);
  const pollResolveRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
      if (retryIntervalRef.current) clearInterval(retryIntervalRef.current);
      if (pollTimeoutRef.current) clearTimeout(pollTimeoutRef.current);
      pollResolveRef.current?.();
    };
  }, []);

  function clearRetryTimers() {
    if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
    if (retryIntervalRef.current) clearInterval(retryIntervalRef.current);
    retryTimeoutRef.current = null;
    retryIntervalRef.current = null;
  }

  function startRecoveryRetryCountdown(milliseconds: number) {
    clearRetryTimers();
    if (!mountedRef.current) return;

    const retryAt = Date.now() + milliseconds;
    setRecoveryRetryMs(milliseconds);
    retryIntervalRef.current = window.setInterval(() => {
      if (!mountedRef.current) return;
      setRecoveryRetryMs(Math.max(0, retryAt - Date.now()));
    }, 250);
    retryTimeoutRef.current = window.setTimeout(() => {
      retryTimeoutRef.current = null;
      if (retryIntervalRef.current) clearInterval(retryIntervalRef.current);
      retryIntervalRef.current = null;
      if (mountedRef.current) setRecoveryRetryMs(0);
    }, milliseconds);
  }

  function waitForPollDelay(milliseconds: number): Promise<boolean> {
    return new Promise((resolve) => {
      pollResolveRef.current = () => {
        pollTimeoutRef.current = null;
        pollResolveRef.current = null;
        resolve(false);
      };
      pollTimeoutRef.current = window.setTimeout(() => {
        pollTimeoutRef.current = null;
        pollResolveRef.current = null;
        resolve(true);
      }, milliseconds);
    });
  }

  const total = p.unitPrice * quantity;
  const max = p.type === "ticket" ? 10 : 100;

  useEffect(() => {
    if (step !== "done" || p.type !== "ticket" || !tickets.length) return;
    const downloadKey = tickets.join("|");
    if (autoDownloadKeyRef.current === downloadKey) return;

    const timer = window.setTimeout(() => {
      if (autoDownloadKeyRef.current === downloadKey) return;
      autoDownloadKeyRef.current = downloadKey;
      if (qrContainerRef.current) {
        void downloadTicketSheet(qrContainerRef.current, tickets).catch(() => {
          setDownloadError("Your tickets are ready. Use the button below to download them.");
        });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [p.type, step, tickets]);

  async function saveTickets() {
    if (!qrContainerRef.current) return;
    setDownloadError("");
    try {
      await downloadTicketSheet(qrContainerRef.current, tickets);
    } catch {
      setDownloadError("We couldn't create the download. Please try again or contact the event organizer.");
    }
  }

  function close() {
    if (step === "done") router.refresh(); // update the vote totals
    setOpen(false);
    setStep("form");
    setError("");
    setDownloadError("");
    setTickets([]);
    setQuantity(1);
    if (step === "done") {
      setPendingTransactionId(null);
      setRecoveryCode(null);
    }
  }

  async function waitForPurchase(transactionId: string, token: string | null) {
    const deadline = Date.now() + AUTO_TICKET_POLL_WINDOW_MS;
    let attempt = 0;
    let hadNetworkError = false;

    while (mountedRef.current && Date.now() < deadline) {
      try {
        const statusResponse = await fetch(`/api/checkout/${transactionId}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(12_000),
        });
        if (!mountedRef.current) return;
        const status = await statusResponse.json().catch(() => ({}));
        if (!mountedRef.current) return;
        if (!statusResponse.ok) throw new Error("Payment status is temporarily unavailable");

        if (status.status === "failed") {
          setError(
            status.failureReason
              ? `${status.failureReason}. No tickets were issued.`
              : "Payment failed or was cancelled. No tickets were issued."
          );
          setPendingTransactionId(null);
          setRecoveryCode(null);
          setTickets([]);
          setStep("form");
          return;
        }

        if (status.status === "completed" && status.type !== p.type) {
          setError("The payment record does not match this purchase. Contact the organizer.");
          setStep("form");
          return;
        }

        if (status.status === "completed" && p.type === "vote") {
          setTickets([]);
          setStep("done");
          return;
        }

        if (status.status === "completed" && p.type === "ticket" && token) {
          const recoveryResponse = await fetch("/api/tickets/recover", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            cache: "no-store",
            body: JSON.stringify({ recoveryCode: token }),
            signal: AbortSignal.timeout(12_000),
          });
          if (!mountedRef.current) return;
          const recovered = await recoveryResponse.json().catch(() => ({}));
          if (!mountedRef.current) return;
          if (
            recoveryResponse.ok &&
            recovered.status === "completed" &&
            isCompleteTicketBundle("completed", "ticket", quantity, recovered.tickets)
          ) {
            setTickets(recovered.tickets);
            setStep("done");
            return;
          }
          if (recoveryResponse.status === 404) {
            setError("The ticket recovery code could not be verified. Keep your code and contact the organizer.");
            setStep("form");
            return;
          }
          if (recoveryResponse.status === 429) {
            const waitMs = retryAfterMs(recoveryResponse.headers.get("Retry-After")) ?? ticketPollDelayMs(attempt);
            startRecoveryRetryCountdown(waitMs);
            setError(`Too many ticket recovery attempts. Please wait ${retryWaitLabel(waitMs)} before checking again. Your payment may still be processing; keep your recovery code.`);
            setStep("form");
            return;
          }
          if (!recoveryResponse.ok && recoveryResponse.status !== 202) {
            hadNetworkError = true;
          }
        }
        if (status.status === "completed" && p.type === "ticket" && !token) {
          setError("This payment completed without its recovery code. Contact the organizer before leaving this page.");
          setStep("form");
          return;
        }
      } catch {
        hadNetworkError = true;
      }

      if (!mountedRef.current) return;
      const delay = ticketPollDelayMs(attempt++);
      if (Date.now() + delay >= deadline) break;
      if (!(await waitForPollDelay(delay)) || !mountedRef.current) return;
    }

    if (!mountedRef.current) return;
    setError(
      hadNetworkError
        ? "We could not confirm the latest status. Your recovery code is safe; check again shortly."
        : "Payment is still processing. Keep your recovery code and check again shortly."
    );
    setStep("form");
  }

  async function pay() {
    if (busy || pollingRef.current) return;
    pollingRef.current = true;
    setBusy(true);
    setError("");
    setTickets([]);
    setStep("waiting");
    try {
      let transactionId = pendingTransactionId;
      let token = recoveryCode;
      if (!transactionId) {
        if (p.type === "ticket") {
          token = createRecoveryToken();
          setRecoveryCode(token);
        }
        const res = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({
            eventId: p.eventId,
            type: p.type,
            quantity,
            phone,
            contestantId: p.contestantId,
            ...(token ? { recoveryCode: token } : {}),
          }),
        });
        if (!mountedRef.current) return;
        const data = await res.json().catch(() => ({}));
        if (!mountedRef.current) return;
        if (typeof data.recoveryCode === "string") {
          token = data.recoveryCode;
          setRecoveryCode(token);
        }
        if (typeof data.transactionId === "string" && data.transactionId) {
          transactionId = data.transactionId;
          setPendingTransactionId(transactionId);
        }
        if (!res.ok && !transactionId) {
          setError(data.error ?? "Could not start payment. Please try again.");
          setRecoveryCode(null);
          setStep("form");
          return;
        }
        if (!transactionId) {
          setError(data.error ?? "The payment request did not return an order reference.");
          setStep("form");
          return;
        }
        if (data.status === "failed") {
          setError("The previous payment attempt failed. Start a new checkout to try again.");
          setPendingTransactionId(null);
          setRecoveryCode(null);
          setStep("form");
          return;
        }
        if (!res.ok && !token && p.type === "ticket") {
          setError(data.error ?? "Payment status is uncertain. Contact the organizer before retrying.");
          setStep("form");
          return;
        }
      }

      if (!transactionId) {
        setError("Could not find this payment. Please contact the organizer.");
        setStep("form");
        return;
      }
      await waitForPurchase(transactionId, token);
    } catch {
      if (mountedRef.current) {
        setError("Network error. Your recovery code remains available; check payment status before retrying.");
        setStep("form");
      }
    } finally {
      pollingRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className={p.className}>
        {p.label}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#d8b66a]/20 bg-zinc-900 p-6 text-white shadow-2xl shadow-black/40">
            {step === "form" && (
              <>
                <h3 className="text-xl font-semibold">
                  {p.type === "ticket" ? "Buy tickets" : `Vote for ${p.contestantName}`}
                </h3>

                <label className="mt-4 block text-sm text-zinc-400">
                  {p.type === "ticket" ? "Number of tickets" : "Number of votes"}
                </label>
                <div className="mt-1 flex items-center gap-3">
                  <button disabled={!!pendingTransactionId} className="h-10 w-10 rounded-lg bg-zinc-800 disabled:opacity-40"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}>-</button>
                  <span className="w-8 text-center text-lg">{quantity}</span>
                  <button disabled={!!pendingTransactionId} className="h-10 w-10 rounded-lg bg-zinc-800 disabled:opacity-40"
                    onClick={() => setQuantity(Math.min(max, quantity + 1))}>+</button>
                </div>

                <label className="mt-4 block text-sm text-zinc-400">M-Pesa number</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0712345678"
                  inputMode="tel"
                  className="mt-1 w-full rounded-lg bg-zinc-800 px-3 py-2 outline-none"
                  disabled={!!pendingTransactionId}
                />

                {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

                <div className="mt-6 flex gap-3">
                  <button onClick={close} className="flex-1 rounded-lg border border-zinc-700 py-2">
                    Cancel
                  </button>
                  <button onClick={pay} disabled={busy || (recoveryRetryMs !== null && recoveryRetryMs > 0)} className="min-h-11 flex-1 rounded-lg bg-[#d8b66a] py-2 font-semibold text-zinc-950 disabled:opacity-60">
                    {busy ? "Checking..." : recoveryRetryMs !== null && recoveryRetryMs > 0 ? `Check again in ${retryWaitLabel(recoveryRetryMs)}` : pendingTransactionId ? "Check payment status" : `Pay KES ${total.toLocaleString()}`}
                  </button>
                </div>
              </>
            )}

            {step === "waiting" && (
              <div className="py-8 text-center">
                <p className="text-lg font-medium">
                  {pendingTransactionId ? "Complete your payment" : "Preparing your payment"}
                </p>
                <p className="mt-2 text-sm text-zinc-400">
                  {pendingTransactionId
                    ? `Check your phone and approve the payment request. ${p.type === "ticket" ? "Your tickets will appear here" : "Your votes will be counted"} once your payment is confirmed.`
                    : "Please wait while we prepare your payment request."}
                </p>
              </div>
            )}

            {step === "done" && (
              <div className="text-center">
                <p className="text-xl font-semibold">Payment confirmed</p>
                {p.type === "vote" ? (
                  <p className="mt-2 text-zinc-400">
                    Your {quantity} vote{quantity > 1 ? "s" : ""} for {p.contestantName} counted.
                  </p>
                ) : (
                  <div className="mt-4 space-y-4">
                    <p className="text-sm text-zinc-400">
                      Your ticket{tickets.length === 1 ? " is" : "s are"} ready. A download should start automatically; if it doesn&apos;t, use the button below. Show the QR code{tickets.length === 1 ? "" : "s"} at the entrance.
                    </p>
                    <div ref={qrContainerRef} className="space-y-4">
                      {tickets.map((code) => (
                        <div key={code} className="rounded-xl bg-white p-4">
                          <QRCodeSVG value={code} className="mx-auto h-40 w-40" />
                          <p className="mt-2 break-all text-xs text-zinc-600">{code}</p>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={saveTickets}
                      className="w-full rounded-lg border border-zinc-700 py-2 font-medium hover:border-[#d8b66a]"
                    >
                      Download ticket QR code{tickets.length === 1 ? "" : "s"}
                    </button>
                    {downloadError && <p className="text-sm text-amber-300">{downloadError}</p>}
                  </div>
                )}
                {recoveryCode && <TicketRecoveryCode code={recoveryCode} />}
                <button onClick={close} className="mt-6 w-full rounded-lg bg-[#d8b66a] py-2 font-semibold text-zinc-950">
                  Done
                </button>
              </div>
            )}
            {step !== "done" && recoveryCode && <TicketRecoveryCode code={recoveryCode} />}
          </div>
        </div>
      )}
    </>
  );
}
