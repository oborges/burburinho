// Brings a phone to a state from phone-states.ts. The fixture app runs on localhost; the phone reaches it through a relay
// that can fail (weak-link.ts). Chrome is driven here; webkit.ts drives the same steps in the system's WebKit.
import { asPhone } from "./synthetic-phone.ts";
import { control, quietCrowd, startFixtureServer } from "./fixture-server.ts";
import { STATES, at, type State, type Step } from "./phone-states.ts";
import { weakLink } from "./weak-link.ts";

/** What a browser must offer for the steps. */
export type Hand = { eval<T = any>(js: string): Promise<T> };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), j = JSON.stringify;
export async function until(p: Hand, js: string, ms = 8000, what = js) { for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await p.eval(js)) return; throw new Error(`never happened: ${what}`); }

/** A fixture room, its relay and the 22 quiet people, reset for every state so one cannot change the next. */
export async function phoneRoom(root: string, deck: string, port = 4455, now?: number | "real") {
  const srv = await startFixtureServer(root, port, now === undefined ? {} : { now }), link = await weakLink(port + 40, port), leave = await quietCrowd(srv.url, deck);
  const id = `fx-${deck}`, say = (...m: object[]) => control(srv.url, deck, ...m), stored = async () => (await fetch(`${srv.url}/api/presentations/${id}`)).json() as any;
  const put = async (body: object) => { const r = await fetch(`${srv.url}/api/presentations/${id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: j(body) }); if (!r.ok) throw new Error(`the presenter's edit was refused: ${await r.text()}`); };
  const save = async (what: "question" | "answers") => {
    const p = await stored(), live = p.slides.find((s: any) => s.id === "choice");
    if (what === "question") live.config.question = /\?$/.test(live.config.question) ? `${live.config.question.slice(0, -1)} ${/pt|brasil/.test(deck) ? "até 2030?" : "by 2030?"}` : `${live.config.question}?`; else live.config.options[0].label += " 2";
    await put({ slides: p.slides, agreed: { deleted: [], order: true }, base: p.updatedAt });
  };
  async function step(p: Hand, s: Step): Promise<void> {
    if ("tap" in s) { await until(p, `(() => { const e = document.querySelector(${j(s.tap)}); return !!e && !e.disabled; })()`, 8000, `${s.tap} can be tapped`); await p.eval(`document.querySelector(${j(s.tap)}).click()`); return void await sleep(60); }
    if ("type" in s) { await until(p, `!!document.querySelector(${j(s.type[0])})`); await p.eval(`(() => { const e = document.querySelector(${j(s.type[0])}); Object.getOwnPropertyDescriptor(e.constructor.prototype, "value").set.call(e, ${j(s.type[1])}); e.dispatchEvent(new Event("input", { bubbles: true })); })()`); return void await sleep(60); }
    if ("place" in s) { const [q, x, y] = s.place; await until(p, `!!document.querySelector(${j(q)})`); await p.eval(`(() => { const e = document.querySelector(${j(q)}), r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: r.left + r.width * ${x}, clientY: r.top + r.height * ${y} })); })()`); return void await sleep(60); }
    if ("slide" in s) { const [q, x] = s.slide; await until(p, `!!document.querySelector(${j(q)})`); await p.eval(`(() => { const e = document.querySelector(${j(q)}); Object.getOwnPropertyDescriptor(e.constructor.prototype, "value").set.call(e, String(+e.min + (e.max - e.min) * ${x})); e.dispatchEvent(new Event("input", { bubbles: true })); })()`); return void await sleep(60); }
    if ("say" in s) return say(...s.say);
    if ("link" in s) { link[s.link](); return void await sleep(120); }
    if ("save" in s) return save(s.save);
    if ("wait" in s) return sleep(s.wait);
    if ("until" in s) return until(p, `!!document.querySelector(${j(s.until)})`);
  }
  return {
    srv, link, say, step, save, stored, put,
    /** Opens the state in `p`; `open` navigates and waits for the page. */
    async reach(p: Hand, st: State, open: (url: string) => Promise<void>, lang: "en" | "pt") {
      link.open(); await say({ t: "end", on: false }, { t: "set", responding: true, showResults: true, qaVisible: true }, { t: "opening", on: true });
      if (st.on) await say(at(st.on));
      if (st.before) await say(...st.before);
      await open(`${link.url}${st.path ?? `/fx${deck}`}?lang=${lang}`);
      await until(p, `!!document.querySelector(".bb-phone h1, .bb-error-page")`);
      for (const s of st.steps ?? []) await step(p, s);
    },
    async stop() { leave(); await link.close(); await srv.stop(); },
  };
}
export { STATES, asPhone };
