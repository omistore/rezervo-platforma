// Lëre bosh për DEMO (të dhënat ruhen vetëm në këtë shfletues).
// Për përdorim real vendos vlerat nga Supabase: Project Settings → API.
window.CONFIG = {
  SUPABASE_URL: "https://buixjairajuxvobahleg.supabase.co",
  SUPABASE_KEY: "sb_publishable_zxUQ0RVHebK50ISWBENbxQ_rylNzK4X",
  SMS: false,          // true pasi ta kesh vënë funksionin send-reset-sms (shih UDHEZIME.md)
  // Pagesa me transfer bankar: shfaqet te paneli kur afrohet skadimi.
  BANK_IBAN: "",      // IBAN-i yt
  BANK_NAME: "",      // emri i marrësit, siç është në bankë
  // Pagesa me kartë (Paddle). Lëre bosh derisa ta kesh llogarinë.
  PADDLE_TOKEN: "",   // "client-side token" (publik), kurrë API key
  PADDLE_PRICE: "",   // ID e çmimit mujor 13€ (fillon me pri_)
  PADDLE_TEST: true   // true = sandbox (pa para të vërteta)
};
