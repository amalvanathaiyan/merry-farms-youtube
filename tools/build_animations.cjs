/* Builds both channels' openings (3 s) and endings (10 s) as 1920x1080 MP4s, and their Shorts badges (1 s,
 * 1080x1920, short-badge.html|mp4), from the locked art.
 *   MerryFarms/animations/opening.html|mp4, ending.html|mp4      (the Merry Egg, from the app repo's brand marks)
 *   NivaJoyNithin/animations/opening.html|mp4, ending.html|mp4   (Joy and her chicks, from joy-and-chicks.html)
 * Each page is a CSS animation; Chrome (via puppeteer-core in resources/node) pauses it and steps through it frame by
 * frame, and ffmpeg joins the frames. Plan: docs/animations.md.
 *   node tools/build_animations.cjs            (all four)
 *   node tools/build_animations.cjs njn-opening        (or mf-badge, njn-badge …)
 */
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { execFileSync } = require("node:child_process")
const { pathToFileURL } = require("node:url")

const ROOT = path.resolve(__dirname, "..")
const puppeteer = require(path.join(ROOT, "resources", "node", "node_modules", "puppeteer-core"))
const FFMPEG = path.join(ROOT, "resources", "ffmpeg", "ffmpeg.exe")
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => fs.existsSync(p))
const FPS = 30

// ── Locked art ───────────────────────────────────────────────────────────────
const marks = fs.readFileSync(path.join(ROOT, "..", "MerryFarms", "src", "components", "art", "brand-marks.generated.ts"), "utf8")
const mark = (name) => JSON.parse(marks.match(new RegExp(`export const ${name} = (".*")`))[1])
const EGG = mark("MERRY_EGG_ANIMATED"), EGG_DEFS = mark("MERRY_EGG_DEFS")
const NJN_DEFS = fs.readFileSync(path.join(ROOT, "NivaJoyNithin", "brand", "joy-and-chicks.html"), "utf8").match(/<svg width="0" height="0".*?<\/svg>/s)[0]

const FONTS = '<link href="https://fonts.googleapis.com/css2?family=Baloo+Thambi+2:wght@500;700;800&display=block" rel="stylesheet">'
const page = (css, body, w = 1920, h = 1080) => `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>
*{margin:0;padding:0;box-sizing:border-box}html,body{width:${w}px;height:${h}px;overflow:hidden}
body{font-family:"Baloo Thambi 2",sans-serif;position:relative}.abs{position:absolute}
@keyframes fade{from{opacity:0}to{opacity:1}}@keyframes fadeout{to{opacity:0}}
${css}</style></head><body>${body}</body></html>`

const ENDING_TA = "நன்றி!", ENDING_EN = "Thanks for watching", ENDING_NEXT = "மீண்டும் சந்திப்போம் · See you next time"

// ── Merry Farms ──────────────────────────────────────────────────────────────
const mfField = `<svg class="abs" style="inset:0" width="1920" height="1080" viewBox="0 0 1920 1080">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE9A8"/><stop offset=".6" stop-color="#FFF6D6"/><stop offset="1" stop-color="#FFFBEA"/></linearGradient></defs>
<rect width="1920" height="1080" fill="url(#sky)"/>
<g opacity=".9">${Array.from({ length: 22 }, (_, i) => `<rect x="${30 + i * 90}" y="790" width="14" height="62" rx="4" fill="#8A5A2B"/>`).join("")}
<rect x="0" y="798" width="1920" height="10" rx="5" fill="#A0703C"/><rect x="0" y="824" width="1920" height="10" rx="5" fill="#A0703C"/></g>
<path d="M0 852C384 792 768 822 1056 842S1632 782 1920 832V1080H0Z" fill="#4CA866"/>
<path d="M0 912C480 862 960 902 1344 882S1728 852 1920 882V1080H0Z" fill="#1E8A4C"/>
<path d="M0 992C576 952 1152 992 1920 962V1080H0Z" fill="#1F6B3A"/></svg>`
const eggSvg = (cls, style) => `<svg class="abs ${cls}" style="${style}" viewBox="0 0 64 64">${EGG_DEFS}${EGG}</svg>`

const mfOpening = page(`
.bg{animation:fade .3s both}
.me-shadow{transform-origin:32px 60.2px;animation:me-shadow .6s ease-out .3s both}
.me-drop{transform-origin:32px 58px;animation:me-drop .75s cubic-bezier(.35,0,.4,1) .3s both}
.me-wiggle{transform-origin:32px 58px;animation:me-wiggle .7s ease-in-out 2.15s}
.me-comb{transform-origin:32px 14px;animation:me-pop .55s cubic-bezier(.3,1.4,.6,1) 1.3s both}
.me-leaf{transform-origin:32px 59.4px;animation:op-unfurl .55s cubic-bezier(.3,1.3,.6,1) both}
.me-l3{animation-delay:.9s}.me-l1{animation-delay:1.02s}.me-l2{animation-delay:1.1s}
.me-open{transform-origin:32px 36.6px;animation:me-blink-out .25s ease-in 1.8s both}
.me-happy{animation:fade .2s ease-out 1.98s both}
.word{left:930px;top:420px;white-space:nowrap;font-weight:800;font-size:170px;line-height:1;letter-spacing:-3px;animation:slidein .6s cubic-bezier(.2,.9,.3,1.15) 1.7s both}
.ta{left:940px;top:610px;white-space:nowrap;font-weight:700;font-size:58px;color:#1F6B3A;animation:fade .4s ease-out 2.1s both}
@keyframes slidein{from{transform:translateX(90px);opacity:0}to{transform:none;opacity:1}}
@keyframes me-shadow{0%{transform:scaleX(.2);opacity:0}55%{transform:scaleX(1.1);opacity:1}100%{transform:scaleX(1);opacity:1}}
@keyframes me-drop{0%{transform:translateY(-52px);opacity:0}12%{opacity:1}52%{transform:translateY(0) scale(1.1,.88)}68%{transform:translateY(-5px) scale(.96,1.05)}84%{transform:translateY(0) scale(1.02,.98)}100%{transform:none;opacity:1}}
@keyframes me-pop{0%{transform:scale(0)}55%{transform:scale(1.18) rotate(-10deg)}75%{transform:scale(.96) rotate(6deg)}100%{transform:none}}
@keyframes me-blink-out{0%{opacity:1;transform:none}60%{transform:scaleY(.1)}100%{opacity:0;transform:scaleY(.1)}}
@keyframes me-wiggle{0%,100%{transform:none}20%{transform:rotate(-7deg)}45%{transform:rotate(6deg)}70%{transform:rotate(-3deg)}}
@keyframes op-unfurl{0%{transform:scale(0,.1)}60%{transform:scale(1.05,1.08)}100%{transform:none}}`,
`<div class="abs bg" style="inset:0">${mfField}</div>${eggSvg("", "left:300px;top:300px;width:540px;height:540px")}
<div class="abs word"><span style="color:#A8262B">Merry</span> <span style="color:#1F6B3A">Farms</span></div>
<div class="abs ta">எங்கள் பண்ணைப் பயணம்</div>`)

const endingCss = (accent, green, brown) => `
.all{position:absolute;inset:0;animation:fade .5s both,fadeout 1s 9s forwards}
.words{left:0;width:880px;top:130px;text-align:center}
.t1{font-weight:800;font-size:130px;line-height:1.1;color:${accent}}
.t2{font-weight:700;font-size:58px;line-height:1.3;color:${green};margin-top:10px}
.t3{font-weight:500;font-size:42px;line-height:1.3;color:${brown}}`
const endingWords = `<div class="abs words"><div class="t1">${ENDING_TA}</div><div class="t2">${ENDING_EN}</div><div class="t3">${ENDING_NEXT}</div></div>`

const mfEnding = page(endingCss("#A8262B", "#1F6B3A", "#5B4A2E") + `
.me-wiggle{transform-origin:32px 58px;animation:idle-wiggle 4s ease-in-out .6s infinite}
.me-open{transform-origin:32px 36.6px;animation:blink 3s 1s infinite}
.me-happy{opacity:0}
.me-leaf{transform-origin:32px 59.4px;animation:sway 3s ease-in-out infinite}
.me-l2{animation-delay:-1s}.me-l3{animation-delay:-2s}
@keyframes idle-wiggle{0%,70%,100%{transform:none}78%{transform:rotate(-5deg)}86%{transform:rotate(4deg)}93%{transform:rotate(-2deg)}}
@keyframes blink{0%,90%,100%{transform:none}95%{transform:scaleY(.1)}}
@keyframes sway{0%,100%{transform:rotate(0)}50%{transform:rotate(2.5deg)}}`,
`<div class="all">${mfField}${eggSvg("", "left:250px;top:470px;width:380px;height:380px")}${endingWords}</div>`)

// Shorts badge, 1 s: the egg pops up in the lower middle with the handle under it.
const BADGE_CSS = `
.bg{animation:fade .12s both}
.pop{transform-origin:50% 100%;animation:pop .45s cubic-bezier(.3,1.5,.6,1) .05s both}
.handle{left:0;width:1080px;top:1390px;text-align:center;white-space:nowrap;font-weight:800;font-size:92px;line-height:1;
  animation:up .3s ease-out .35s both}
@keyframes pop{0%{transform:scale(0);opacity:0}55%{transform:scale(1.14,.92);opacity:1}78%{transform:scale(.96,1.05)}100%{transform:none;opacity:1}}
@keyframes up{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}`
const mfFieldTall = `<svg class="abs" style="inset:0" width="1080" height="1920" viewBox="0 0 1080 1920">
<defs><linearGradient id="skyT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE9A8"/><stop offset=".6" stop-color="#FFF6D6"/><stop offset="1" stop-color="#FFFBEA"/></linearGradient></defs>
<rect width="1080" height="1920" fill="url(#skyT)"/>
<path d="M0 1620C300 1570 620 1600 1080 1590V1920H0Z" fill="#4CA866"/>
<path d="M0 1700C380 1660 760 1690 1080 1670V1920H0Z" fill="#1E8A4C"/>
<path d="M0 1800C420 1770 760 1800 1080 1780V1920H0Z" fill="#1F6B3A"/></svg>`
const mfBadge = page(BADGE_CSS + `
.me-open{transform-origin:32px 36.6px;animation:blink .3s ease-in-out .6s}
.me-happy{opacity:0}
@keyframes blink{0%,100%{transform:none}50%{transform:scaleY(.1)}}`,
`<div class="abs bg" style="inset:0">${mfFieldTall}</div>
<div class="abs pop" style="left:290px;top:860px;width:500px;height:500px">${eggSvg("", "inset:0;width:500px;height:500px")}</div>
<div class="abs handle"><span style="color:#A8262B">@Merry</span><span style="color:#1F6B3A">-Farms</span></div>`, 1080, 1920)

// ── NivaJoyNithin ───────────────────────────────────────────────────────────
const njnField = `<svg class="abs hills" style="inset:0" width="1920" height="1080" viewBox="0 0 1920 1080">
<path d="M0 830Q960 770 1920 830V1080H0Z" fill="#7DBE62"/><path d="M0 920Q960 860 1920 920V1080H0Z" fill="#5AA34B"/>
<path d="M0 1010Q960 960 1920 1010V1080H0Z" fill="#4A8F3E"/></svg>`
const WARM = "radial-gradient(ellipse at 40% 38%,#FFF9E8 0,#FCE7B0 60%,#F6CF78 100%)"
const trio = (style) => `<svg class="abs" style="${style}" viewBox="0 0 380 250">
<g id="gJoy" class="bird"><use href="#joy" x="102" y="46" width="176" height="191"/></g>
<g id="gNiva" class="bird"><use href="#niva" x="28" y="108" width="104" height="122"/></g>
<g id="gNithin" class="bird"><use href="#nithin" x="248" y="108" width="104" height="122"/></g></svg>`
const NAME = '<span id="wNiva" class="w" style="color:#C98316">Niva</span><span id="wJoy" class="w" style="color:#8A4A22">Joy</span><span id="wNithin" class="w" style="color:#B23A1E">Nithin</span>'

const njnOpening = page(`
body{background:${WARM}}
.hills{animation:rise .45s ease-out both}
.bird{transform-box:fill-box;transform-origin:50% 100%}
#gNiva{animation:hopin-l .5s ease-out .3s both,hop .32s ease-out 1.8s}
#gNithin{animation:hopin-r .5s ease-out .8s both,wiggle .4s ease-in-out 1.32s,hop .32s ease-out 2.3s}
#gJoy{animation:popup .5s cubic-bezier(.3,1.4,.6,1) 1.3s both,hop .32s ease-out 2.05s}
.name{left:930px;top:430px;white-space:nowrap;font-weight:800;font-size:140px;line-height:1;letter-spacing:-2px}
.w{display:inline-block;transform-origin:50% 100%;animation:pop .35s cubic-bezier(.3,1.5,.6,1) both}
#wNiva{animation-delay:1.8s}#wJoy{animation-delay:2.05s}#wNithin{animation-delay:2.3s}
.tag{left:940px;top:600px;white-space:nowrap;font-weight:700;font-size:46px;color:#3D7A33;animation:fade .4s ease-out 2.5s both}
@keyframes rise{from{transform:translateY(260px)}to{transform:none}}
@keyframes hopin-l{0%{transform:translate(-460px,0);opacity:0}10%{opacity:1}25%{transform:translate(-345px,-42px)}50%{transform:translate(-230px,0) scale(1.08,.9)}75%{transform:translate(-115px,-30px)}100%{transform:none;opacity:1}}
@keyframes hopin-r{0%{transform:translate(460px,0);opacity:0}10%{opacity:1}25%{transform:translate(345px,-42px)}50%{transform:translate(230px,0) scale(1.08,.9)}75%{transform:translate(115px,-30px)}100%{transform:none;opacity:1}}
@keyframes popup{0%{transform:scale(.1);opacity:0}20%{opacity:1}60%{transform:scale(1.08,.94)}80%{transform:scale(.97,1.04)}100%{transform:none;opacity:1}}
@keyframes hop{0%,100%{transform:none}45%{transform:translateY(-16px) scale(.97,1.04)}80%{transform:scale(1.05,.95)}}
@keyframes wiggle{0%,100%{transform:none}30%{transform:rotate(-6deg)}70%{transform:rotate(5deg)}}
@keyframes pop{0%{transform:scale(0);opacity:0}60%{transform:scale(1.15);opacity:1}100%{transform:none;opacity:1}}`,
`${NJN_DEFS}${njnField}${trio("left:150px;top:300px;width:760px;height:500px")}<div class="abs name">${NAME}</div>
<div class="abs tag">எங்கள் பண்ணை, எங்கள் வாழ்க்கை</div>`)

const njnEnding = page(`body{background:${WARM}}` + endingCss("#8A4A22", "#3D7A33", "#6B5040") + `
.bird{transform-box:fill-box;transform-origin:50% 100%}
#gJoy{animation:bob 2.8s ease-in-out infinite}
#gNiva{animation:bob 2.2s ease-in-out -.7s infinite,hop .35s ease-out 3s,hop .35s ease-out 7s}
#gNithin{animation:bob 2.5s ease-in-out -1.3s infinite,hop .35s ease-out 5s}
@keyframes bob{0%,100%{transform:none}50%{transform:translateY(-3px) scale(1.01,.99)}}
@keyframes hop{0%,100%{transform:none}45%{transform:translateY(-14px) scale(.97,1.04)}80%{transform:scale(1.05,.95)}}`,
`${NJN_DEFS}<div class="all">${njnField}${trio("left:120px;top:400px;width:640px;height:421px")}${endingWords}</div>`)

// Shorts badge, 1 s: Joy and the chicks pop up in a small circle with the handle under it.
const njnBadge = page(`body{background:${WARM}}` + BADGE_CSS + `
.disc{left:250px;top:780px;width:580px;height:580px;border-radius:50%;background:#FFF9E8;border:14px solid #8A4A22;
  box-shadow:0 18px 40px rgba(138,74,34,.25);overflow:hidden}`,
`${NJN_DEFS}<svg class="abs bg" style="inset:0" width="1080" height="1920" viewBox="0 0 1080 1920">
<path d="M0 1640Q540 1580 1080 1640V1920H0Z" fill="#7DBE62"/><path d="M0 1730Q540 1670 1080 1730V1920H0Z" fill="#5AA34B"/>
<path d="M0 1820Q540 1770 1080 1820V1920H0Z" fill="#4A8F3E"/></svg>
<div class="abs pop disc">${trio("left:20px;top:90px;width:512px;height:337px")}</div>
<div class="abs handle"><span style="color:#8A4A22">@</span>${NAME}</div>`, 1080, 1920)

// ── Render ───────────────────────────────────────────────────────────────────
const JOBS = {
  "mf-opening": ["MerryFarms", "opening", mfOpening, 3],
  "mf-ending": ["MerryFarms", "ending", mfEnding, 10],
  "njn-opening": ["NivaJoyNithin", "opening", njnOpening, 3],
  "njn-ending": ["NivaJoyNithin", "ending", njnEnding, 10],
  "mf-badge": ["MerryFarms", "short-badge", mfBadge, 1, 1080, 1920],
  "njn-badge": ["NivaJoyNithin", "short-badge", njnBadge, 1, 1080, 1920],
}

async function render(browser, dir, name, html, seconds, w = 1920, h = 1080, only = null) {
  // a version refined in the Art studio (<name>.custom.html) is used instead of the template
  const custom = path.join(ROOT, dir, "animations", `${name}.custom.html`)
  if (!only && fs.existsSync(custom)) html = fs.readFileSync(custom, "utf8")
  const htmlPath = only ? only.html : path.join(ROOT, dir, "animations", `${name}.html`)
  if (!only) fs.writeFileSync(htmlPath, html)
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), "anim-"))
  const tab = await browser.newPage()
  await tab.setViewport({ width: w, height: h, deviceScaleFactor: 1 })
  await tab.goto(pathToFileURL(htmlPath).href, { waitUntil: "networkidle0" })
  await tab.evaluate(() => document.fonts.ready)
  const total = Math.round(seconds * FPS)
  for (let f = 0; f < total; f++) {
    await tab.evaluate((ms) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms }), (f * 1000) / FPS)
    await tab.screenshot({ path: path.join(frames, `f${String(f).padStart(5, "0")}.png`) })
  }
  await tab.close()
  const mp4 = only ? only.mp4 : path.join(ROOT, dir, "animations", `${name}.mp4`)
  execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-framerate", String(FPS), "-i", path.join(frames, "f%05d.png"),
    "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
    "-c:a", "aac", "-b:a", "128k", mp4])
  fs.rmSync(frames, { recursive: true, force: true })
  console.log("wrote", path.relative(ROOT, mp4), `(${seconds} s)`)
}

;(async () => {
  const want = process.argv.slice(2)
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--force-device-scale-factor=1"] })
  try {
    // any page into a video: --html <file> --out <mp4> --seconds <n> [--size WxH]  (Art studio previews)
    const arg = (k) => { const i = want.indexOf(k); return i >= 0 ? want[i + 1] : null }
    if (arg("--html")) {
      const [w, h] = (arg("--size") ?? "1920x1080").split("x").map(Number)
      await render(browser, "", "", "", Number(arg("--seconds") ?? 3), w, h, { html: path.resolve(arg("--html")), mp4: path.resolve(arg("--out")) })
      return
    }
    for (const [key, [dir, name, html, secs, w, h]] of Object.entries(JOBS)) if (!want.length || want.includes(key)) await render(browser, dir, name, html, secs, w, h)
  } finally {
    await browser.close()
  }
})().catch((e) => { console.error(e); process.exit(1) })
