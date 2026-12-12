import assert from "node:assert/strict";
import test from "node:test";
import { CONSENT_STATE_PROPERTY, CONSENT_STORAGE_KEY, CONSENT_TTL_MS, appliedConsent, getConsent, setConsent, track } from "../js/analytics.js";

// Kiểm thử kiểu interleaving cho việc hợp nhất consent giữa storage, hai tab và lựa chọn chưa lưu được.
// Tab A chạy setConsent (tuỳ chọn) → getConsent → track('search'); tab B chen 0–2 thao tác vào trước BẤT KỲ thao tác storage
// nào của A, hoặc giữa các lần gọi. Sự kiện `storage` của B tới A ở ranh giới giữa hai lần gọi (như giữa hai task của trình
// duyệt) hoặc, với các ca A ghi hỏng, CHƯA tới lần nào. Mọi tab dùng chung một đồng hồ giả (Date.now), chạy hai chế độ: tăng
// 1 ms sau mỗi thao tác storage, hoặc đứng yên (bản ghi lệch tương lai 1 ms vẫn còn ở tương lai lúc A đọc).
// Chế độ đọc lỗi: sau setConsent, mọi lần A đọc storage đều ném; A phải trả null, hạ gtag và không gửi hit nào (search lẫn
// feedback), bất kể B chen thao tác gì.
//
// Oracle chỉ dùng thứ tự thật của các thao tác ghi (số thứ tự trong log) để xếp thứ tự, không dùng `at`:
//   - Sự kiện ghi: mỗi setItem/removeItem đổi storage của B, mỗi lần thu hồi (removeItem) của A, và lựa chọn của A. Giá trị
//     của sự kiện ở điểm r là 'granted'/'denied' khi bản ghi hợp lệ theo đồng hồ ở r; xoá, hết hạn, `at` ở tương lai so với
//     đồng hồ ở r (dù chỉ 1 ms) đều là null (chưa đồng ý).
//   - Lựa chọn của A ghi được thì nằm đúng ở lần setItem thành công. "granted" không ghi được KHÔNG là sự kiện (chỉ lần A gỡ
//     bản ghi cũ là một lần xoá). "denied" không ghi được nằm ở bất kỳ điểm nào từ lúc A gỡ được bản ghi cũ (không gỡ được:
//     lần đọc đầu tiên của lần ghi) tới lần đọc cuối của lần ghi.
//   - V(r): tập giá trị "sự kiện ghi cuối cùng trước điểm r" qua mọi vị trí có thể của lựa chọn A. Một lần đọc linearize ở một
//     điểm r bất kỳ trong khoảng của nó.
// Khẳng định cho mọi thứ tự:
//   1. linearizable: kết quả getConsent nằm trong V(r) (hoặc null) ở một điểm r của lần đọc; V(r) chỉ có một giá trị ở mọi điểm
//      thì kết quả phải đúng giá trị đó;
//   2. fail-closed: 'granted' (và search được gửi) chỉ khi có điểm r mà V(r) = {granted}, tức không còn thứ tự nào khác cho ra
//      giá trị khác; kết quả khác 'granted' thì gtag không được giữ 'granted'; tab B chỉ thấy 'granted' khi storage cuối giữ
//      bản ghi granted hợp lệ.

const NOW = 1_800_000_000_000;
const rec = (choice, at) => JSON.stringify({ v: 1, choice, at });

/** Giá trị một bản ghi lúc ghi/đọc ở thời điểm `at`: chỉ bản ghi đúng định dạng, không ở tương lai, chưa hết hạn mới có giá trị. */
function valueOf(raw, at) {
  if (raw === null || raw === undefined) return null;
  try {
    const record = JSON.parse(raw);
    if (record?.v !== 1 || (record.choice !== "granted" && record.choice !== "denied") || !Number.isFinite(record.at)) return null;
    return record.at > at || at - record.at > CONSENT_TTL_MS ? null : record.choice;
  } catch {
    return null;
  }
}

const INITIAL = {
  absent: () => null,
  granted: () => rec("granted", NOW - 1000),
  denied: () => rec("denied", NOW - 1000),
  expired: () => rec("granted", NOW - CONSENT_TTL_MS - 1),
  future: () => rec("granted", NOW + 40 * CONSENT_TTL_MS),
};
/**
 * Thao tác của tab B; `granted`/`denied` đi qua setConsent thật, còn lại ghi thẳng storage (kèm số `n` riêng để không
 * chuỗi nào lặp lại khi đồng hồ đứng yên). `skew1ms`/`skew1s`: bản ghi granted lệch tương lai 1 ms / 1 s so với đồng hồ
 * chung lúc ghi. Đồng hồ chạy: `skew1ms` sau một bước đã không còn ở tương lai nên không xét; đồng hồ đứng yên: chỉ xét
 * các thao tác mà đồng hồ có ý nghĩa (hết hạn/tương lai xa đã có ở chế độ chạy).
 */
const B_ACTIONS = {
  1: ["granted", "denied", "remove", "expired", "future", "skew1s"],
  0: ["granted", "denied", "remove", "skew1ms", "skew1s"],
};
/** Kịch bản lỗi khi A ghi: setItem lần 1/lần 2 có ném quota không, removeItem (gỡ bản ghi cũ) có ném không. */
const QUOTA = [
  { name: "ghi được", fail: [false, false], noRemove: false },
  { name: "quota lần 1", fail: [true, false], noRemove: false },
  { name: "quota cả hai lần", fail: [true, true], noRemove: false },
  { name: "quota lần 1, không gỡ được", fail: [true, false], noRemove: true },
  { name: "quota cả hai lần, không gỡ được", fail: [true, true], noRemove: true },
];

function scenario({ initial, applied, choice, quota, plan, tick, deliverEvents, readBroken = false }) {
  let clock = NOW;
  const store = new Map();
  const first = INITIAL[initial]();
  if (first !== null) store.set(CONSENT_STORAGE_KEY, first);

  /** @type {{seq: number, kind: string, raw?: string | null, clock: number}[]} */
  const log = [];
  let seq = 0;
  const note = (kind, raw) => {
    log.push({ seq: seq++, kind, raw, clock });
    clock += tick;
  };

  // Sự kiện `storage` B gây ra chờ tới ranh giới task kế tiếp của A (`deliverEvents`), hoặc không bao giờ tới trong lúc A
  // đọc/track (`deliverEvents = false`): A không được dựa vào sự kiện để biết tab khác đã đổi consent.
  const queuedForA = [];
  const listenersA = [];
  const deliver = () => {
    if (!deliverEvents) return;
    for (const event of queuedForA.splice(0)) for (const [type, fn] of listenersA) if (type === "storage") fn(event);
  };

  let aOps = 0;
  let fired = 0;
  let inSet = false;
  // Chế độ đọc lỗi: từ lần getConsent sau setConsent trở đi, mọi lần A đọc storage đều ném (storage bị chặn giữa chừng).
  let readFails = false;
  let setAttempts = 0;
  let writeRemoveSeen = false;
  const inject = (slot) => {
    for (const step of plan) {
      if (step.slot !== slot) continue;
      fired += 1;
      runB(step.action);
    }
  };

  const base = (name) => ({
    location: { hostname: "tqccl.com", pathname: "/tra-cuu/tuong/", href: "https://tqccl.com/tra-cuu/tuong/" },
    document: { cookie: "" },
    name,
  });
  const callsA = [];
  const tabA = {
    ...base("A"),
    gtag: (...args) => callsA.push(args),
    addEventListener: (type, fn) => listenersA.push([type, fn]),
    localStorage: {
      getItem(key) {
        inject(aOps++);
        if (readFails) {
          note("A-get-fail");
          throw Object.assign(new Error("blocked"), { name: "SecurityError" });
        }
        const value = store.get(key) ?? null;
        note(inSet ? "A-set-get" : "A-get", value);
        return value;
      },
      setItem(key, value) {
        inject(aOps++);
        const attempt = inSet ? setAttempts++ : -1;
        if (attempt >= 0 && quota.fail[Math.min(attempt, 1)]) {
          note("A-set-fail");
          throw Object.assign(new Error("quota"), { name: "QuotaExceededError" });
        }
        store.set(key, value);
        note("A-set-ok", value);
      },
      removeItem(key) {
        inject(aOps++);
        const writePath = inSet && !writeRemoveSeen && setAttempts > 0;
        if (writePath) writeRemoveSeen = true;
        if (writePath && quota.noRemove) {
          note("A-wremove-fail");
          throw new Error("storage blocked");
        }
        store.delete(key);
        note(writePath ? "A-wremove" : "event", null);
      },
    },
  };
  if (applied) tabA[CONSENT_STATE_PROPERTY] = applied;

  const tabB = {
    ...base("B"),
    gtag: () => {},
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      // Ghi/xoá không đổi storage (xoá khóa đã trống) không phải thao tác ghi quan sát được: không bắn `storage`, không là
      // sự kiện của oracle.
      setItem(key, value) {
        const changed = store.get(key) !== value;
        store.set(key, value);
        note(changed ? "event" : "B-noop", value);
        if (changed) queuedForA.push({ key });
      },
      removeItem(key) {
        const changed = store.has(key);
        store.delete(key);
        note(changed ? "event" : "B-noop", null);
        if (changed) queuedForA.push({ key });
      },
    },
  };
  let nonce = 0;
  const raw = (at) => JSON.stringify({ v: 1, choice: "granted", at, n: (nonce += 1) });
  function runB(action) {
    if (action === "granted" || action === "denied") setConsent(action, tabB);
    else if (action === "remove") tabB.localStorage.removeItem(CONSENT_STORAGE_KEY);
    else if (action === "expired") tabB.localStorage.setItem(CONSENT_STORAGE_KEY, raw(clock - CONSENT_TTL_MS - 60_000));
    else if (action === "future") tabB.localStorage.setItem(CONSENT_STORAGE_KEY, raw(clock + 40 * CONSENT_TTL_MS));
    else if (action === "skew1ms") tabB.localStorage.setItem(CONSENT_STORAGE_KEY, raw(clock + 1));
    else tabB.localStorage.setItem(CONSENT_STORAGE_KEY, raw(clock + 1000));
  }

  const span = (fn) => {
    deliver();
    const begin = seq;
    note("begin");
    const result = fn();
    const end = seq;
    note("end");
    return { result, begin, end };
  };

  const realNow = Date.now;
  Date.now = () => clock;
  let set = null;
  let get;
  let sent;
  let applyAfterGet;
  let choiceB;
  try {
    if (choice) {
      set = span(() => {
        inSet = true;
        try {
          return setConsent(choice, tabA);
        } finally {
          inSet = false;
        }
      });
    }
    inject("pre-get");
    readFails = readBroken;
    get = span(() => getConsent(tabA));
    applyAfterGet = appliedConsent(tabA);
    inject("pre-track");
    const before = callsA.length;
    const tracked = span(() => {
      globalThis.window = tabA;
      try {
        track("search", { search_term: "synthetic-test" });
        track("feedback", { feedback_type: "bug" });
      } finally {
        delete globalThis.window;
      }
    });
    const events = callsA.slice(before).filter(([kind]) => kind === "event");
    sent = { ...tracked, result: events.some(([, name]) => name === "search"), anyEvent: events.length > 0 };
    readFails = false;
    choiceB = getConsent(tabB);
  } finally {
    Date.now = realNow;
  }
  if (fired !== plan.length) return { skipped: true, aOps };

  // Vị trí lựa chọn của A.
  const setLog = set ? log.filter((entry) => entry.seq > set.begin && entry.seq < set.end) : [];
  const persisted = setLog.find((entry) => entry.kind === "A-set-ok");
  // "granted" chỉ tồn tại khi đã nằm trong storage: granted không ghi được không phải sự kiện ghi, chỉ còn lần A gỡ bản ghi
  // cũ (nếu gỡ được) là một sự kiện xoá thật.
  const lostGrant = Boolean(set) && !persisted && choice === "granted";
  let range = null;
  let emptyPin = false;
  if (set && !persisted && choice === "denied") {
    const removed = setLog.find((entry) => entry.kind === "A-wremove");
    const firstRead = setLog.find((entry) => entry.kind === "A-set-get");
    const lastFail = setLog.filter((entry) => entry.kind === "A-set-fail").at(-1);
    const finalRead = setLog.find((entry) => entry.kind === "A-set-get" && entry.seq > lastFail.seq);
    range = [(removed ?? firstRead).seq, finalRead.seq];
    emptyPin = finalRead.raw === null;
  }
  const writes = log.filter((entry) => entry.kind === "event" || entry.kind === "A-set-ok" || (lostGrant && entry.kind === "A-wremove"));
  const lastBefore = (r, after = -Infinity) => {
    const hit = writes.filter((entry) => entry.seq <= r && entry.seq > after).at(-1);
    return hit;
  };
  // Giá trị ở điểm r tính theo đồng hồ ở r: bản ghi lệch tương lai chỉ có giá trị khi đồng hồ đã thật sự tới `at` của nó.
  const valueAt = (raw, r) => valueOf(raw, log[r].clock);
  const valuesAt = (r) => {
    const latest = lastBefore(r);
    const plain = valueAt(latest ? latest.raw : first, r);
    if (!range) return new Set([plain]);
    const out = new Set();
    if (r < range[1]) out.add(plain);
    for (let p = range[0]; p <= Math.min(range[1], r); p += 1) {
      const later = lastBefore(r, p);
      out.add(later ? valueAt(later.raw, r) : choice);
    }
    return out;
  };
  const points = ({ begin, end }) => Array.from({ length: end - begin + 1 }, (_, i) => valuesAt(begin + i));
  // Khóa trống không mang phiên bản: "denied" chưa lưu ghim vào khóa trống không phân biệt được "tab khác ghi rồi xoá" với
  // "không ai động vào" (ABA), dù sự kiện `storage` đã tới hay chưa. Khi đó A được phép trả mọi giá trị KHÔNG cấp quyền
  // (null, hoặc 'denied' nó đang ghim); 'granted' vẫn phải đúng thứ tự.
  const ambiguousAt = () => emptyPin;
  return { skipped: false, aOps, get, sent, applyAfterGet, appliedEnd: appliedConsent(tabA), choiceB, finalB: valueOf(store.get(CONSENT_STORAGE_KEY) ?? null, clock), points, ambiguousAt, readBroken, log };
}

const onlyGranted = (values) => values.size === 1 && values.has("granted");
const singleton = (all) => all.every((values) => values.size === 1 && [...values][0] === [...all[0]][0]) ? [...all[0]][0] : undefined;

function check(run, label) {
  if (run.readBroken) {
    // Storage không đọc được: không có "granted" đã lưu đọc được, nên không hit nào và gtag không giữ granted.
    assert.equal(run.get.result, null, `${label}: đọc lỗi mà getConsent=${run.get.result}`);
    assert.notEqual(run.applyAfterGet, "granted", `${label}: đọc lỗi mà gtag còn granted`);
    assert.equal(run.sent.anyEvent, false, `${label}: đọc lỗi mà vẫn có hit`);
    assert.notEqual(run.appliedEnd, "granted", `${label}: đọc lỗi mà gtag còn granted sau track`);
    return;
  }
  const atGet = run.points(run.get);
  const result = run.get.result;
  const fits = (values) => (result === "granted" ? onlyGranted(values) : result === null || values.has(result));
  const ambiguous = run.ambiguousAt(run.get) && result !== "granted";
  assert.ok(ambiguous || atGet.some(fits), `${label}: getConsent=${result} không khớp thứ tự nào ${JSON.stringify(atGet.map((v) => [...v]))}`);
  const only = singleton(atGet);
  if (only !== undefined && !ambiguous) assert.equal(result, only, `${label}: thứ tự không mơ hồ thì getConsent phải là ${only}`);
  if (result !== "granted") assert.notEqual(run.applyAfterGet, "granted", `${label}: getConsent=${result} mà gtag còn granted`);

  const atTrack = run.points(run.sent);
  if (run.sent.result) assert.ok(atTrack.some(onlyGranted), `${label}: search được gửi khi chưa chắc chắn granted ${JSON.stringify(atTrack.map((v) => [...v]))}`);
  if (singleton(atTrack) === "granted" && !run.ambiguousAt(run.sent)) assert.ok(run.sent.result, `${label}: granted không mơ hồ mà search không đi`);
  if (run.choiceB === "granted") assert.equal(run.finalB, "granted", `${label}: tab B thấy granted khi storage không có granted hợp lệ`);
}

test("interleaving hai tab: mọi thứ tự ghi/xoá/hết hạn/`at` tương lai hay lệch ≤1 s, kể cả quota ở từng bước và đọc storage ném lỗi, đều linearizable và fail-closed", (t) => {
  const ops = [null, ...["granted", "denied"].flatMap((choice) => QUOTA.map((quota) => ({ choice, quota })))];
  let runs = 0;
  for (const tick of [1, 0]) for (const initial of Object.keys(INITIAL)) {
    for (const applied of [null, "granted"]) {
      for (const op of ops) for (const deliverEvents of op?.quota.fail[1] ? [true, false] : [true]) {
        const setup = { initial, applied, choice: op?.choice ?? null, quota: op?.quota ?? QUOTA[0], tick, deliverEvents };
        const name = `đồng hồ +${tick}/${deliverEvents ? "sự kiện storage tới" : "sự kiện storage CHƯA tới"}/${initial}/gtag=${applied}/${op ? `bấm ${op.choice}, ${op.quota.name}` : "không bấm"}`;
        const quiet = scenario({ ...setup, plan: [] });
        check(quiet, name);
        runs += 1;
        // Đọc storage ném lỗi từ lần getConsent sau setConsent: kèm 0 hoặc 1 thao tác chen của B ở mọi chỗ.
        const broken = { ...setup, readBroken: true };
        const brokenSlots = [...Array.from({ length: quiet.aOps + 4 }, (_, i) => i), "pre-get", "pre-track"];
        for (const plan of [[], ...brokenSlots.flatMap((slot) => B_ACTIONS[tick].map((action) => [{ slot, action }]))]) {
          const run = scenario({ ...broken, plan });
          if (run.skipped) continue;
          check(run, `${name} | đọc storage ném lỗi | B ${plan.map((s) => `${s.action}@${s.slot}`).join(", ") || "không"}`);
          runs += 1;
        }
        // Chừa thêm chỗ: thao tác chen của B có thể làm A đọc/thu hồi thêm vài lần.
        const slots = [...Array.from({ length: quiet.aOps + 4 }, (_, i) => i), "pre-get", "pre-track"];
        const steps = slots.flatMap((slot) => B_ACTIONS[tick].map((action) => ({ slot, action })));
        for (let i = 0; i < steps.length; i += 1) {
          const single = scenario({ ...setup, plan: [steps[i]] });
          if (!single.skipped) {
            check(single, `${name} | B ${steps[i].action}@${steps[i].slot}`);
            runs += 1;
          }
          for (let j = i; j < steps.length; j += 1) {
            for (const plan of steps[i].slot === steps[j].slot && i !== j ? [[steps[i], steps[j]], [steps[j], steps[i]]] : [[steps[i], steps[j]]]) {
              const run = scenario({ ...setup, plan });
              if (run.skipped) continue;
              check(run, `${name} | B ${plan.map((s) => `${s.action}@${s.slot}`).join(", ")}`);
              runs += 1;
            }
          }
        }
      }
    }
  }
  t.diagnostic(`đã chạy ${runs} thứ tự`);
  assert.ok(runs > 10_000, `đã chạy ${runs} thứ tự`);
});
