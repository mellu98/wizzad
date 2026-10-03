# L'archivio su AWS S3

Video, foto e audio di wizzadd.ai passano da una porta sola, `lib/archivio.ts`. Senza configurazione vanno su Supabase Storage (bucket `studio`), come sempre. Con le cinque variabili qui sotto i file **nuovi** vanno su un bucket S3; quelli di prima restano su Supabase, si leggono e si cancellano da lì.

## 1. Il bucket

Nella console AWS → S3 → **Create bucket**:

- **Nome**: per esempio `wizzadd-archivio` (minuscole, cifre, trattini).
- **Regione**: `eu-south-1` (Milano) o `eu-west-1` (Irlanda). La regione va scritta uguale nella variabile.
- **Object Ownership**: ACLs disabled (il default).
- **Block Public Access**: togli la spunta da *Block public access to buckets and objects granted through new public bucket policies* e da *…any public bucket policies*. Le due voci sulle ACL restano spuntate.

I file devono essere leggibili da un indirizzo pubblico, come oggi su Supabase: li leggono il browser (anteprime, fotogrammi della classificazione), i fornitori di generazione (KIE, ElevenLabs) e il render.

## 2. La lettura pubblica (Bucket policy)

Bucket → Permissions → **Bucket policy**, sostituendo `NOME-BUCKET`:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "LetturaPubblica",
    "Effect": "Allow",
    "Principal": "*",
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::NOME-BUCKET/*"
  }]
}
```

Si può leggere da CloudFront invece che dal bucket diretto (più veloce in Italia, e il bucket può restare privato con Origin Access Control): in quel caso metti l'indirizzo di CloudFront in `ARCHIVIO_S3_URL_PUBBLICO`.

## 3. CORS

Bucket → Permissions → **Cross-origin resource sharing**, con i domini da cui si usa l'app:

```json
[{
  "AllowedOrigins": ["https://IL-TUO-DOMINIO", "http://localhost:3000"],
  "AllowedMethods": ["GET", "PUT", "HEAD"],
  "AllowedHeaders": ["*"],
  "ExposeHeaders": ["ETag", "Content-Length", "Content-Type"],
  "MaxAgeSeconds": 3600
}]
```

`PUT` serve perché il browser carica i file direttamente nel bucket con un indirizzo firmato (le funzioni del server non reggono file da centinaia di MB). `GET` serve perché la Libreria estrae i fotogrammi delle clip nel browser per classificarle: senza CORS la classificazione delle clip già caricate fallisce.

## 4. L'utente che scrive

IAM → Users → **Create user** (per esempio `wizzadd-archivio`), senza accesso alla console, con questa policy inline:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"], "Resource": "arn:aws:s3:::NOME-BUCKET/*" },
    { "Effect": "Allow", "Action": "s3:ListBucket", "Resource": "arn:aws:s3:::NOME-BUCKET" }
  ]
}
```

Poi Security credentials → **Create access key** (uso: *Application running outside AWS*). La chiave segreta si vede una volta sola.

## 5. Le variabili su Vercel

Progetto → Settings → **Environment Variables**, ambiente Production (e Preview se serve):

| variabile | esempio | note |
|---|---|---|
| `ARCHIVIO_S3_BUCKET` | `wizzadd-archivio` | |
| `ARCHIVIO_S3_REGIONE` | `eu-south-1` | |
| `ARCHIVIO_S3_ACCESS_KEY_ID` | `AKIA…` | |
| `ARCHIVIO_S3_SECRET_ACCESS_KEY` | (segreta) | segnala *Sensitive* |
| `ARCHIVIO_S3_URL_PUBBLICO` | `https://media.tuodominio.it` | facoltativa: solo con CloudFront o un dominio tuo |

I nomi sono nostri di proposito: su Vercel le funzioni girano su AWS Lambda, che imposta da sé `AWS_REGION` e le chiavi `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` del proprio runtime, e Vercel riserva quei nomi. Le chiavi non vanno mai scritte in chat, nel codice o in un file del repository: solo qui.

Poi **Redeploy**: le variabili valgono dal deploy successivo.

## 6. La verifica

Apri **Integrazioni**: in cima, «Archivio dei file» dice dove vanno i file nuovi. Se manca qualcosa lo dice per nome, e finché non è completo i caricamenti si fermano con quel messaggio invece di finire in silenzio nel posto sbagliato. Poi carica una clip dalla Libreria: l'indirizzo del file deve cominciare col dominio del bucket (o di CloudFront), e la clip deve classificarsi da sola.

## I file di prima

Restano su Supabase e restano «nostri»: le schede li leggono, la Libreria li classifica, il cestino li cancella da lì, il pacchetto per chi compra li scarica. Spostarli su S3 è un passo separato (si copia il file, si riscrive l'URL su ogni riga che lo usa, si cancella l'originale solo dopo la rilettura): si fa quando l'archivio nuovo ha girato qualche giorno senza problemi.
