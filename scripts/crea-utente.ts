/**
 * Crea (o aggiorna) un utente d'accesso a Jarvis.
 *
 *   npx tsx scripts/crea-utente.ts pivetta.lorenzo04@gmail.com 'la-tua-password'
 *   npx tsx scripts/crea-utente.ts nuovo@brand.it 'password' onyx owner
 *
 * Fa due cose distinte, che restano distinte:
 *
 *   1. l'identità in Supabase Auth (email + password, confermata subito:
 *      non c'è SMTP da configurare e non serve un link via mail);
 *   2. il posto in `account_members` — ruolo e account. Un utente senza posto
 *      non entra: avere una password non è avere un accesso.
 *
 * La password non passa mai da un file né da un commit: la scrivi qui, sul
 * tuo terminale, e finisce cifrata dentro Supabase.
 *
 * Serve SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nell'ambiente.
 */

const [, , emailArg, password, brandArg, ruoloArg] = process.argv;

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

function esci(messaggio: string): never {
  console.error(`\n✕ ${messaggio}\n`);
  process.exit(1);
}

if (!emailArg || !password) {
  esci("Uso: npx tsx scripts/crea-utente.ts <email> <password> [brand] [owner|member|superadmin]");
}
if (!url || !key) esci("Mancano SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nell'ambiente.");
if (password.length < 10) esci("Password troppo corta: almeno 10 caratteri.");

const email = emailArg.trim().toLowerCase();
const ruolo = ruoloArg ?? "superadmin";
const brand = brandArg ?? "onyx";

const admin = (percorso: string, init: RequestInit = {}) =>
  fetch(`${url}/auth/v1/${percorso}`, {
    ...init,
    headers: {
      apikey: key, Authorization: `Bearer ${key}`,
      "Content-Type": "application/json", ...(init.headers ?? {}),
    },
  });

const rest = (percorso: string, init: RequestInit = {}) =>
  fetch(`${url}/rest/v1/${percorso}`, {
    ...init,
    headers: {
      apikey: key, Authorization: `Bearer ${key}`,
      "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}),
    },
  });

async function main() {
  // 1. l'identità
  const cerca = await admin(`admin/users?filter=${encodeURIComponent(email)}`);
  const trovati = (await cerca.json().catch(() => ({}))) as { users?: { id: string; email: string }[] };
  const esistente = (trovati.users ?? []).find((u) => u.email?.toLowerCase() === email);

  if (esistente) {
    const r = await admin(`admin/users/${esistente.id}`, {
      method: "PUT",
      body: JSON.stringify({ password, email_confirm: true }),
    });
    if (!r.ok) esci(`Aggiornamento password fallito: ${await r.text()}`);
    console.log(`· utente esistente, password aggiornata (${email})`);
  } else {
    const r = await admin("admin/users", {
      method: "POST",
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    if (!r.ok) esci(`Creazione utente fallita: ${await r.text()}`);
    console.log(`· utente creato (${email})`);
  }

  // 2. il posto
  const accRes = await rest(`accounts?brand=eq.${encodeURIComponent(brand)}&select=id,brand,name`);
  const account = ((await accRes.json()) as { id: number; brand: string; name: string }[])[0];
  if (!account) esci(`Nessun account con brand «${brand}». Crealo prima in accounts.`);

  const memRes = await rest(`account_members?email=eq.${encodeURIComponent(email)}&select=id,role`);
  const membro = ((await memRes.json()) as { id: number; role: string }[])[0];

  if (membro) {
    if (membro.role !== ruolo) {
      const r = await rest(`account_members?id=eq.${membro.id}`, {
        method: "PATCH", body: JSON.stringify({ role: ruolo }),
      });
      if (!r.ok) esci(`Aggiornamento ruolo fallito: ${await r.text()}`);
      console.log(`· ruolo aggiornato a ${ruolo}`);
    } else {
      console.log(`· già membro con ruolo ${ruolo}`);
    }
  } else {
    const r = await rest("account_members", {
      method: "POST",
      body: JSON.stringify({ account_id: account.id, email, role: ruolo }),
    });
    if (!r.ok) esci(`Inserimento membro fallito: ${await r.text()}`);
    console.log(`· membro aggiunto all'account ${account.name} come ${ruolo}`);
  }

  // 3. la rilettura: una scrittura non verificata non è una scrittura
  const check = await rest(`account_members?email=eq.${encodeURIComponent(email)}&select=email,role,account_id`);
  const finale = ((await check.json()) as { email: string; role: string }[])[0];
  if (!finale) esci("Rilettura fallita: il membro non risulta salvato.");

  console.log(`\n✓ ${finale.email} può accedere come ${finale.role} su ${account.brand}`);
  console.log(`  Prova l'accesso su /accedi. Quando funziona, imposta ACCESSO_UTENTE=1`);
  console.log(`  su Vercel: da quel momento senza sessione non si entra più.\n`);
}

main().catch((e) => esci((e as Error).message));
