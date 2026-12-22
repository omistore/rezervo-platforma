# Si ta vësh online

**Provë në kompjuter:** hape `index.html`. Pa konfigurim punon si demo.

Llogaria e re merr disa rezervime shembull në panel, për ta provuar. Ato nuk shfaqen te klientët dhe nuk bllokojnë oraret. Hiqi me butonin **Hiq rezervimet shembull** te seksioni "Rezervimet".

Demoja **Driteza Nails** ka logo, adresë shembull, orar, shërbime për thonj me përshkrim/kohëzgjatje/çmim dhe disa termine të zëna, që të shihet si duket paneli dhe faqja për klientin. Klientët nuk paguajnë përmes platformës; biznesi i cakton çmimet e shërbimeve dhe paguan abonimin.

Në panelin e biznesit, **Blloko orar** përdoret për termine që biznesi i ka marrë jashtë platformës. Klientët shohin vetëm që ajo kohë nuk është e lirë, jo hollësitë e rezervimit.

**Për biznese reale:**

Nëse databaza është krijuar më herët, ekzekuto `migration_demo_bookings.sql` në Supabase → SQL Editor; mos e ri-ekzekuto `schema.sql`.

1. Krijo një projekt falas te supabase.com.
2. SQL Editor → ngjit `schema.sql` → Run.
3. Project Settings → API Keys → kopjo adresën e projektit dhe çelësin `publishable` te `config.js`. Mos përdor kurrë çelësin `secret` në faqen publike.
4. Te netlify.com (Add new site → Deploy manually) tërhiqe folderin `platforma`.
5. Linku i çdo biznesi: `adresa-jote/?b=emri-biznesit` (e gjen te paneli).

**Abonimet:** 10 ditët e para janë falas, pastaj 13€ në muaj. Ndryshimi i provës vlen për regjistrimet e reja; për databazën ekzistuese ekzekuto `migration_trial_10_days.sql`. Pasi të paguajë, zgjate me komandën në fund të `schema.sql`.

**SMS për fjalëkalim të harruar (opsionale, me pagesë):**

1. Hap llogari te twilio.com dhe merr një numër ose emër dërguesi. Kontrollo çmimin dhe rregullat për Kosovë, Shqipëri dhe Turqi.
2. Supabase → Edge Functions → Secrets: shto `TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_FROM`.
3. Vëre funksionin: `supabase functions deploy send-reset-sms`.
4. Te `config.js` vendos `SMS: true`.

Pa SMS, kodet i sheh në SQL Editor (komanda në fund të `schema.sql`) dhe i dërgon me WhatsApp.

**Pagesa me transfer bankar (mënyra më e thjeshtë për fillim):**

1. Te `config.js` shkruaj `BANK_IBAN` dhe `BANK_NAME`.
2. Biznesit i shfaqet karta "Paguaj me bankë" kur i mbeten 3 ditë ose më pak.
3. Kur paratë të kenë arritur në bankë (jo vetëm me pamje ekrani), zgjate abonimin te Supabase → SQL Editor:
   `update businesses set active_until = greatest(active_until, current_date) + interval '1 month' where slug = 'emri-i-biznesit';`

**Pagesa me kartë (Paddle):** klientët nuk paguajnë; vetëm biznesi, pasi i mbaron afati.

1. Llogari te paddle.com (provo së pari te sandbox). Krijo produktin me çmim mujor 13€ dhe merr `pri_...`.
2. Developer tools → Authentication: krijo "client-side token". Vendose me `pri_...` te `config.js`.
3. `supabase functions deploy paddle-webhook --no-verify-jwt`
4. Paddle → Notifications: shto adresën e funksionit, ngjarja `transaction.completed`.
5. Supabase secrets: `PADDLE_WEBHOOK_SECRET` dhe `PADDLE_PRICE_ID`.
6. Kur të punojë në sandbox, ndërro tokenin e çmimin me ato të vërtetat dhe vendos `PADDLE_TEST: false`.

**Admini (vetëm për ty):** lidhja **Admin** është në fund të ballinës dhe hap `admin.html`. Hyrja përdor emrin e përdoruesit `admin` dhe fjalëkalimin që e vendos privatisht në Supabase. Paneli tregon të gjitha bizneset, datat e regjistrimit, numrin/statusin e bizneseve, abonimet që po skadojnë ose kanë skaduar, dhe lejon miratimin/bllokimin e bizneseve e zgjatjen e abonimit.

Për databazën ekzistuese, ekzekuto një herë `migration_admin_username.sql` në Supabase → SQL Editor; migrimi ruan hash-in e fjalëkalimit ekzistues dhe ia cakton llogarisë emrin `admin`. Nëse ende nuk është krijuar rreshti i adminit, përdor komandën te fundi i `schema.sql` dhe vendos fjalëkalimin tënd privat. Për një instalim të ri, përdor `schema.sql`. Në demo: username `admin`, password `admin1234`.

**Gjuhët:** shqip, English, Türkçe dhe Deutsch (butonat me flamuj lart). Kur regjistrohet, zgjedhja e Gjermanisë vendos gjermanishten dhe prefiksin telefonik +49. Për databazën ekzistuese, ekzekuto një herë `migration_germany.sql` në Supabase → SQL Editor; mos e ekzekuto `schema.sql` përsëri. Tekstet janë te `i18n.js`.

**Ende mungon:** njoftimi për rezervim të ri kur paneli është i mbyllur (kur është i hapur, punon), verifikimi i numrit të klientit me SMS.
