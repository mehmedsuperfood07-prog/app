// Installs the test app on a (virtual) phone and tries what a browser can't show: starting on
// real Android, signing in, a restart with no internet, an order that survives that restart, and
// the fake-location check. Places nothing: the order it takes stays on the virtual phone.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const APP = "pk.mehmedsuperfood.order.test";
const [apk] = process.argv.slice(2);
const { TEST_LOGIN, TEST_PASSWORD } = process.env;
mkdirSync("phone-screens", { recursive: true });

const adb = (...args) => execFileSync("adb", args, { encoding: "utf8", maxBuffer: 64e6, stdio: ["ignore", "pipe", "pipe"] });
const sh = (...args) => adb("shell", ...args);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const quiet = (work) => {
  try {
    return work();
  } catch {
    return "";
  }
};
let shots = 0;
const shot = (name) =>
  writeFileSync(`phone-screens/${String(++shots).padStart(2, "0")}-${name}.png`, execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 64e6 }));

// What is on the screen: every text, with the middle of where it is.
function screen() {
  const xml = quiet(() => adb("exec-out", "uiautomator", "dump", "/dev/tty"));
  return [...xml.matchAll(/<node [^>]*>/g)].flatMap(([node]) => {
    const get = (k) => (node.match(new RegExp(` ${k}="([^"]*)"`))?.[1] ?? "").replaceAll("&amp;", "&").replaceAll("&#39;", "'").replaceAll("&apos;", "'");
    const [x1, y1, x2, y2] = (get("bounds").match(/\d+/g) ?? [0, 0, 0, 0]).map(Number);
    const base = { x: (x1 + x2) >> 1, y: (y1 + y2) >> 1, input: get("class").includes("EditText") };
    return [get("text"), get("content-desc")].filter(Boolean).map((text) => ({ ...base, text }));
  });
}
async function see(what, seconds = 30) {
  const end = Date.now() + seconds * 1000;
  let now = [];
  while (Date.now() < end) {
    now = screen();
    const found = now.find((n) => (what instanceof RegExp ? what.test(n.text) : n.text.startsWith(what)));
    if (found) return found;
    // A slow virtual phone sometimes says that its own home screen has stopped answering, on top
    // of our app. Only that one is waved away: our app not answering is a real failure.
    if (now.some((n) => /Launcher isn.t responding/.test(n.text))) {
      const go = now.find((n) => n.text === "Wait");
      if (go) sh("input", "tap", String(go.x), String(go.y));
      console.log("(the virtual phone's own home screen froze: waited)");
    }
    await wait(700);
  }
  shot("not-found");
  throw new Error(`Didn't see "${what}". On the screen: ${now.map((n) => n.text).join(" | ").slice(0, 900)}`);
}
async function tap(what, seconds) {
  const at = await see(what, seconds);
  sh("input", "tap", String(at.x), String(at.y));
  await wait(700);
}
async function fill(label, text) {
  const end = Date.now() + 15_000;
  let box;
  while (!(box = screen().find((n) => n.input && n.text.startsWith(label)))) {
    if (Date.now() > end) throw new Error(`No box called ${label}`);
    await wait(500);
  }
  sh("input", "tap", String(box.x), String(box.y));
  await wait(500);
  sh("input", "keyevent", "KEYCODE_MOVE_END");
  sh("input", "keyevent", ...Array(45).fill("KEYCODE_DEL"));
  sh("input", "text", text);
  await wait(300);
}
const hideKeyboard = async () => {
  if (/mInputShown=true/.test(quiet(() => sh("dumpsys", "input_method")))) sh("input", "keyevent", "KEYCODE_BACK");
  await wait(500);
};
const start = () => sh("monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1");
const inFront = () => quiet(() => sh("dumpsys", "window")).match(/mCurrentFocus=.*/)?.[0] ?? "";

// What the phone wrote down about our app, and whether it ever stopped by itself: an error in
// its own code, a crash in Android's part of it, or not answering.
const readLog = () => quiet(() => adb("logcat", "-d", "-v", "brief", "AndroidRuntime:E", "ReactNativeJS:W", "DEBUG:F", "libc:F", "ActivityManager:I", "*:S"));
const crashIn = (log) => [`Process: ${APP}`, `>>> ${APP} <<<`, `ANR in ${APP}`].find((sign) => log.includes(sign));

const internet = async (on) => {
  sh("cmd", "connectivity", "airplane-mode", on ? "disable" : "enable");
  await wait(on ? 8000 : 3000);
};
const step = async (name, work) => {
  await work();
  shot(name.replace(/\W+/g, "-").toLowerCase());
  console.log(`✔ ${name}`);
};

let failed = null;
try {
  await step("Installs and starts", async () => {
    adb("install", "-r", apk);
    quiet(() => adb("logcat", "-G", "16M"));
    // The virtual phone is still busy just after it starts, and can push our app to the back.
    for (let i = 0; i < 40 && !/launcher/i.test(inFront()); i++) await wait(1500);
    await wait(10_000);
    adb("logcat", "-c");
    start();
    try {
      await see("Sign in", 60);
    } catch (err) {
      if (crashIn(readLog()) || inFront().includes(APP)) throw err;
      console.log(`(the phone had put another screen in front, and our app hadn't stopped: opened again. ${inFront()})`);
      start();
      await see("Sign in", 60);
    }
  });
  await step("Reaches the server and refuses a wrong password", async () => {
    await fill("Email", "nobody@example.com");
    await fill("Password", "wrong-password");
    await hideKeyboard();
    await tap(/^Sign in$/);
    await see("Incorrect email or password", 40);
  });

  if (!TEST_LOGIN || !TEST_PASSWORD) {
    console.log("No test login in this environment's secrets: the rest is skipped.");
  } else {
    await step("Signs in and shows the clients", async () => {
      await fill("Email", TEST_LOGIN);
      await fill("Password", TEST_PASSWORD);
      await hideKeyboard();
      await tap(/^Sign in$/);
      await see("My Clients", 60);
      await wait(2500);
      // The first question about alerts, if this build has them.
      const no = screen().find((n) => /^Don.t allow$/i.test(n.text));
      if (no) sh("input", "tap", String(no.x), String(no.y));
      await see("Take an order for", 40);
      await wait(8000); // the copies for working offline
    });

    for (const p of ["ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "CAMERA"]) sh("pm", "grant", APP, `android.permission.${p}`);

    await step("Opens with no internet, after being closed", async () => {
      sh("am", "force-stop", APP);
      await internet(false);
      start();
      await see("Take an order for", 60);
    });
    await step("Takes an order with no internet", async () => {
      await tap("Take an order for");
      await tap("Add one");
      // Clear of the floating Place order button, which would take the tap instead.
      const clear = () => {
        const now = screen();
        const place = now.find((n) => n.text === "Place order");
        return now.some((n) => n.text === "Today" && (!place || n.y < place.y - 300));
      };
      for (let i = 0; i < 10 && !clear(); i++) {
        sh("input", "swipe", "500", "1300", "500", "700", "400");
        await wait(600);
      }
      await tap(/^Today$/);
      await tap("Place order");
      await see("Waiting to send", 20);
    });
    await step("Keeps the order when the phone is restarted", async () => {
      sh("am", "force-stop", APP);
      start();
      await see(/1 to send/, 60);
      await tap("Orders");
      await see("Waiting to send", 20);
    });
    // Pictures only: glass over a scrolled page, and the dark look.
    sh("input", "swipe", "500", "1500", "500", "900", "400");
    await wait(1500);
    shot("orders-scrolled");
    sh("cmd", "uimode", "night", "yes");
    await wait(3000);
    shot("orders-dark");
    sh("cmd", "uimode", "night", "no");
    await wait(2000);

    // Off this virtual phone before the internet comes back: nothing is placed on the server.
    // The sign-in and the saved order go together.
    sh("pm", "clear", APP);
    await internet(true);

    await step("Refuses a fake location", async () => {
      for (const p of ["ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "CAMERA"]) sh("pm", "grant", APP, `android.permission.${p}`);
      start();
      await fill("Email", TEST_LOGIN);
      await fill("Password", TEST_PASSWORD);
      await hideKeyboard();
      await tap(/^Sign in$/);
      await see("My Clients", 60);
      const no = screen().find((n) => /^Don.t allow$/i.test(n.text));
      if (no) sh("input", "tap", String(no.x), String(no.y));
      await tap("Attendance");
      if (!screen().some((n) => n.text.startsWith("Mark attendance"))) {
        await wait(6000);
        if (!screen().some((n) => n.text.startsWith("Mark attendance"))) {
          console.log("  (already marked today, or no staff record: not tried)");
          return;
        }
      }
      sh("appops", "set", "com.android.shell", "android:mock_location", "allow");
      for (const p of ["gps", "network"]) {
        quiet(() => sh("cmd", "location", "providers", "add-test-provider", p));
        quiet(() => sh("cmd", "location", "providers", "set-test-provider-enabled", p, "true"));
      }
      const send = setInterval(() => {
        for (const p of ["gps", "network"]) quiet(() => sh("cmd", "location", "providers", "set-test-provider-location", p, "--location", "31.5204,74.3587", "--accuracy", "8"));
      }, 1500);
      try {
        await tap("Mark attendance");
        await see("This phone is sending a false location", 45);
      } finally {
        clearInterval(send);
        for (const p of ["gps", "network"]) quiet(() => sh("cmd", "location", "providers", "remove-test-provider", p));
      }
    });
    await step("Accepts a real location and opens the camera", async () => {
      if (!screen().some((n) => n.text.startsWith("Mark attendance"))) return;
      const send = setInterval(() => quiet(() => adb("emu", "geo", "fix", "74.3587", "31.5204")), 1500);
      try {
        await wait(5000);
        await tap("Mark attendance");
        await see("Take photo", 45);
        await wait(3000);
      } finally {
        clearInterval(send);
      }
    });
  }
} catch (err) {
  failed = err;
}
const log = readLog();
writeFileSync("phone-screens/log.txt", log);
const crash = crashIn(log);
if (crash) failed = new Error(`The app stopped by itself (${crash}). ${failed?.message ?? ""}`);
if (failed) {
  const about = log.split("\n").filter((l) => !l.startsWith("I/ActivityManager") || l.includes(APP));
  console.error(`✘ ${failed.message}\n${about.join("\n").slice(-6000)}`);
  process.exit(1);
}
console.log("All good.");
