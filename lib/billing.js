const available =
  "3 + COALESCE((SELECT SUM(credits) FROM payments WHERE student=?1 AND kind=?2 AND settled=1),0) - (SELECT COUNT(*) FROM uses WHERE student=?1 AND kind=?2)";
export const failure = (message, status = 400) =>
  Object.assign(new Error(message), { status });
export async function balances(db, student) {
  const values = await Promise.all(
    ["report", "slides"].map(async (k) =>
      Number(
        (
          await db
            .prepare("SELECT " + available + " AS n")
            .bind(student, k)
            .first()
        ).n,
      ),
    ),
  );
  return { report: values[0], slides: values[1] };
}
export async function redeem(db, student, kind, key) {
  const res = await db
    .prepare(
      "INSERT OR IGNORE INTO uses(student,kind,operation) SELECT ?1,?2,?3 WHERE (" +
        available +
        ")>0",
    )
    .bind(student, kind, key)
    .run();
  if (
    !res.meta.changes &&
    !(await db
      .prepare("SELECT 1 FROM uses WHERE student=? AND kind=? AND operation=?")
      .bind(student, kind, key)
      .first())
  )
    throw failure(
      "Vos trois utilisations gratuites de ce format sont épuisées. Un crédit est nécessaire pour cet export.",
      402,
    );
}
export function offer(e) {
  const amount = Number(e.PACK_AMOUNT_MILLIMES),
    credits = Number(e.PACK_CREDITS);
  return e.KONNECT_API_KEY &&
    e.KONNECT_WALLET_ID &&
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    Number.isSafeInteger(credits) &&
    credits > 0
    ? { amount, credits }
    : null;
}
const host = (e) =>
  e.KONNECT_SANDBOX === "true"
    ? "https://api.sandbox.konnect.network/api/v2"
    : "https://api.konnect.network/api/v2";
export async function checkout(e, student, kind, origin) {
  const pack = offer(e);
  if (!pack)
    throw failure(
      "Le paiement sera disponible après la configuration du tarif et du compte marchand.",
      503,
    );
  const id = crypto.randomUUID();
  const res = await fetch(host(e) + "/payments/init-payment", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": e.KONNECT_API_KEY,
    },
    body: JSON.stringify({
      receiverWalletId: e.KONNECT_WALLET_ID,
      token: "TND",
      type: "immediate",
      amount: pack.amount,
      orderId: id,
      description:
        "Be Smart · " +
        pack.credits +
        " crédits " +
        (kind === "report" ? "rapport" : "présentation"),
      successUrl: origin + "/?paiement=" + id,
      failUrl: origin + "/?paiement=" + id,
      lifespan: 30,
    }),
  });
  if (!res.ok) throw failure("Konnect n’a pas pu ouvrir le paiement.", 502);
  const { paymentRef, payUrl } = await res.json();
  let url;
  try {
    url = new URL(payUrl);
  } catch {
    throw failure("Lien de paiement manquant.", 502);
  }
  if (
    url.protocol !== "https:" ||
    !/(^|\.)konnect\.network$/.test(url.hostname) ||
    !paymentRef
  )
    throw failure("Réponse de paiement invalide.", 502);
  await e.DB.prepare(
    "INSERT INTO payments(id,student,kind,amount,credits,ref) VALUES(?,?,?,?,?,?)",
  )
    .bind(id, student, kind, pack.amount, pack.credits, paymentRef)
    .run();
  return { id, url: url.href };
}
export async function verifyPayment(e, student, id) {
  const p = await e.DB.prepare(
    "SELECT * FROM payments WHERE id=? AND student=?",
  )
    .bind(id, student)
    .first();
  if (!p) throw failure("Commande introuvable.", 404);
  if (p.settled) return { settled: true };
  const res = await fetch(host(e) + "/payments/" + encodeURIComponent(p.ref), {
    headers: { "x-api-key": e.KONNECT_API_KEY },
  });
  if (!res.ok) throw failure("Vérification temporairement indisponible.", 502);
  const { payment: v } = await res.json();
  if (v?.status !== "completed") return { settled: false };
  if (
    v.id !== p.ref ||
    v.orderId !== p.id ||
    v.token !== "TND" ||
    Number(v.reachedAmount) !== p.amount
  )
    throw failure(
      "Les détails du règlement ne correspondent pas à la commande.",
      409,
    );
  await e.DB.prepare("UPDATE payments SET settled=1 WHERE id=? AND settled=0")
    .bind(id)
    .run();
  return { settled: true };
}
