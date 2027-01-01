// Was eine Seite nicht selbst darf.
const LOGIN = /^(SID|HSID|SSID|APISID|SAPISID|SIDCC|LOGIN_INFO|__Secure-.*(SID|SIDTS|SIDCC))$/;

/** „Ohne Konto“: YouTube vergisst die Anmeldung, Google nicht. So geht es später ohne Passwort zurück. */
async function signOut() {
  for (const cookie of await chrome.cookies.getAll({ domain: "youtube.com" }))
    if (LOGIN.test(cookie.name)) await chrome.cookies.remove({ url: `https://${cookie.domain.replace(/^\./, "")}${cookie.path}`, name: cookie.name });
}

async function quit() {
  for (const w of await chrome.windows.getAll()) chrome.windows.remove(w.id);
}

chrome.runtime.onMessage.addListener((what, _, answer) => {
  if (what === "ende") void quit();
  else if (what === "ohne-konto") {
    signOut().finally(() => answer(true));
    return true;
  }
});
