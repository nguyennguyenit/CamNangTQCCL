// Google Analytics 4 + Consent Mode v2, chế độ "advanced": gtag nạp ngay từ đầu, mọi quyền mặc định là TỪ CHỐI (chỉ gửi
// ping không cookie) cho tới khi người dùng bấm Đồng ý ở thanh đồng ý (js/consent-banner.js).
//   - Thiết lập (dataLayer, gtag, consent mặc định, áp lựa chọn đã lưu, nạp gtag.js) chạy ở script inline thứ hai của <head>
//     (SiteLayout phát): mã ở src/lib/analytics-loader.ts, id đo và danh sách host lấy từ js/config.js.
//   - Module này là phần chạy trong trang: `track()` gửi sự kiện tuỳ chỉnh; `getConsent()`/`setConsent()` đọc/ghi lựa chọn.
// Trang không bật GA (host ngoài `ANALYTICS_CONFIG.hosts`, trang quản trị) thì `track`/`setConsent` là no-op. Import được
// trong Node (test, build): không chạm window/document/localStorage ở top level, mọi hàm nhận cửa sổ tường minh.

import { ANALYTICS_CONFIG } from './config.js';
import { stripLocale } from './i18n.js';

/** Khóa localStorage của lựa chọn đồng ý: JSON `{v, choice: 'granted' | 'denied', at: <ms>}`. */
export const CONSENT_STORAGE_KEY = 'analyticsConsent';
/** Phiên bản định dạng lựa chọn đã lưu; đổi định dạng thì tăng số này để hỏi lại. */
export const CONSENT_VERSION = 1;
/** Lựa chọn hết hạn sau 12 tháng (365 ngày) và thanh đồng ý hỏi lại. */
export const CONSENT_TTL_MS = 365 * 24 * 60 * 60 * 1000;
/**
 * Thuộc tính trên `window` ghi `analytics_storage` mà gtag đang giữ: script <head> (src/lib/analytics-loader.ts) đặt
 * `'granted'` khi cấp quyền từ lựa chọn đã lưu, `applyConsent` đặt mỗi lần báo Consent Mode. Không có giá trị là mặc định
 * của script <head>: từ chối. Đây là nguồn duy nhất cho câu hỏi "tab này đang cấp quyền không": khóa trong localStorage có
 * thể bị tab khác xoá trước khi module này chạy hoặc trước khi sự kiện `storage` tới, nên không suy ra được từ storage.
 */
export const CONSENT_STATE_PROPERTY = 'analyticsConsentState';
/** Một tham số sự kiện dài hơn mức này bị cắt (giới hạn giá trị tham số của GA4 là 100 ký tự). */
const PARAM_VALUE_MAX = 100;

/** Cửa sổ của trang; ngoài trình duyệt (Node test, build) là `null`. */
const pageWindow = () => (typeof window === 'undefined' ? null : window);

/**
 * Trang quản trị ở mọi ngôn ngữ (`/quan-tri/`, `/zh/quan-tri/`, …): không bao giờ nạp GA.
 * @param {string | null | undefined} pathname
 */
export function isAdminPath(pathname) {
  const path = stripLocale(pathname);
  return path === '/quan-tri' || path.startsWith('/quan-tri/');
}

/**
 * Host được gửi số liệu (domain chính). localhost, *.pages.dev, www.tqccl.com và bản build test thì không.
 * @param {string | null | undefined} hostname
 */
export function isAnalyticsHost(hostname) {
  return ANALYTICS_CONFIG.hosts.includes(String(hostname));
}

/**
 * Trang này có bật GA không: đúng host, không phải trang quản trị và script `<head>` đã dựng `gtag`.
 * @param {any} [win] cửa sổ trang (mặc định `window`)
 */
export function isAnalyticsEnabled(win = pageWindow()) {
  const location = win?.location;
  if (!location) return false;
  return isAnalyticsHost(location.hostname) && !isAdminPath(location.pathname) && typeof win.gtag === 'function';
}

/**
 * Lựa chọn đã lưu còn hiệu lực: `'granted'`, `'denied'`, hoặc `null` (chưa chọn, hỏng, khác phiên bản, quá hạn,
 * hoặc `at` ở tương lai). `at` lớn hơn `now` phải bị từ chối: hiệu `now - at` âm nên so với hạn luôn đúng và lựa chọn
 * không bao giờ hết hạn.
 * Hàm này được nhúng NGUYÊN THÂN vào script inline của <head> (src/lib/analytics-loader.ts) nên phải tự đủ: không tham
 * chiếu biến ngoài thân hàm (mọi hằng nhận qua tham số) và dùng cú pháp ES5 như các script inline khác.
 * @param {string | null | undefined} raw giá trị localStorage
 * @param {number} now
 * @param {number} ttlMs
 * @param {number} version
 * @returns {'granted' | 'denied' | null}
 */
export function parseStoredConsent(raw, now, ttlMs, version) {
  try {
    var value = JSON.parse(String(raw));
    if (!value || value.v !== version || typeof value.at !== 'number') return null;
    if (value.choice !== 'granted' && value.choice !== 'denied') return null;
    if (value.at > now) return null;
    return now - value.at <= ttlMs ? value.choice : null;
  } catch (error) {
    return null;
  }
}

/**
 * Bản ghi tab khác ghi chen trong lúc `getConsent` đang đọc lại được phép có `at` lớn hơn đồng hồ của lần đọc tối đa chừng
 * này: hai tab cùng đồng hồ hệ điều hành nhưng mốc `Date.now()` mỗi tab có thể bị làm tròn (giảm độ phân giải đồng hồ để
 * chống dò vân tay) và `now` người gọi chụp có thể cũ hơn lúc đọc lại. Vượt mức này là lệch đồng hồ: không hợp lệ.
 */
const CONSENT_RACE_TOLERANCE_MS = 1000;

/**
 * Phân loại một giá trị storage, chỉ bằng nội dung bản ghi (không so `at` giữa các tab để xếp thứ tự):
 *   - `'granted'` / `'denied'`: đúng phiên bản, đúng choice, `at` hữu hạn, không vượt `latestAt` và chưa quá hạn so với `now`;
 *   - `'expired'`: đúng định dạng nhưng quá hạn (cần dọn và thu hồi);
 *   - `'invalid'`: hỏng, sai phiên bản, sai choice, `at` không hữu hạn hoặc ở tương lai (vượt `latestAt`);
 *   - `'absent'`: không có khóa.
 * Với `latestAt === now` kết quả hợp lệ trùng `parseStoredConsent` (bản ES5 nhúng trong script <head>).
 * @param {string | null} raw
 * @param {number} now
 * @param {number} latestAt mốc `at` lớn nhất còn chấp nhận
 * @returns {'granted' | 'denied' | 'expired' | 'invalid' | 'absent'}
 */
function classifyStoredConsent(raw, now, latestAt) {
  if (raw === null) return 'absent';
  try {
    const value = JSON.parse(String(raw));
    if (!value || value.v !== CONSENT_VERSION || typeof value.at !== 'number' || !Number.isFinite(value.at)) return 'invalid';
    if (value.choice !== 'granted' && value.choice !== 'denied') return 'invalid';
    if (value.at > latestAt) return 'invalid';
    return now - value.at > CONSENT_TTL_MS ? 'expired' : value.choice;
  } catch {
    return 'invalid';
  }
}

/** Cửa sổ đã thu hồi vì lựa chọn hết hạn hoặc bị xoá, cho tới khi có lựa chọn hợp lệ mới. */
const revokedWindows = new WeakSet();
/**
 * Lựa chọn mà `setConsent` đã áp nhưng không ghi được vào storage (`setItem` ném, ví dụ `QuotaExceededError`), theo từng
 * cửa sổ: `{choice, raw}`, `raw` là giá trị storage mà CHÍNH các thao tác của tab này để lại (xem `writeStoredChoice`).
 * Thứ tự giữa tab này và tab khác chỉ dựa vào việc storage có còn đúng `raw` đó không (so nội dung, không so đồng hồ):
 *   - còn đúng `raw`: không tab nào ghi sau lựa chọn này, `getConsent` xét nó TRƯỚC storage (storage có thể còn bản ghi
 *     cũ không gỡ được);
 *   - storage khác `raw`: tab khác ghi sau, lựa chọn chưa lưu bị bỏ và storage quyết định (fail-closed nếu không hợp lệ).
 * Bản ghi mỗi lần ghi một khác (`at`, `choice`) nên storage không thể quay về đúng một chuỗi cũ. Khóa TRỐNG thì có thể:
 * tab khác ghi rồi xoá (ví dụ bấm Đồng ý rồi bấm Từ chối khi storage đầy) trông y hệt chưa ai động vào. Vì vậy `granted`
 * ghim vào khóa trống bị bỏ ngay khi có sự kiện `storage` của khóa này (mơ hồ → chưa đồng ý); `denied` thì giữ.
 * `granted` chỉ được nhớ khi lần ghi không thấy tab nào chen vào; `denied` thì luôn nhớ (thắng mọi trạng thái mơ hồ).
 */
const unpersistedChoices = new WeakMap();
/** Cửa sổ đã có listener `storage` bỏ `granted` chưa lưu đang ghim vào khóa trống (xem `unpersistedChoices`). */
const unpersistedWatchers = new WeakSet();
/** Giá trị đọc được khi storage chặn đọc: khác mọi giá trị thật (chuỗi hoặc `null`). */
const STORAGE_UNREADABLE = Symbol('storage-unreadable');
/** Số lần `getConsent` đọc lại khi storage bị tab khác đổi giữa chừng, trước khi thôi (trả `null`, hạ gtag, không xoá gì). */
const CONSENT_READ_ATTEMPTS = 3;

/** @param {any} win */
function readStoredRaw(win) {
  try {
    return win.localStorage.getItem(CONSENT_STORAGE_KEY);
  } catch {
    return STORAGE_UNREADABLE;
  }
}

/**
 * Nhớ lựa chọn chưa lưu được (xem `unpersistedChoices`). Một lần cho mỗi cửa sổ, nghe `storage` ở pha capture (trước
 * listener của thanh đồng ý, đăng ký không capture, gọi lại `getConsent`) để bỏ `granted` đang ghim vào khóa trống khi tab
 * khác ghi hay xoá khóa.
 * @param {any} win
 * @param {'granted' | 'denied'} choice
 * @param {string | null} raw
 */
function rememberUnpersistedChoice(win, choice, raw) {
  unpersistedChoices.set(win, { choice, raw });
  if (unpersistedWatchers.has(win)) return;
  try {
    win.addEventListener('storage', (/** @type {StorageEvent} */ event) => {
      if (event.key !== CONSENT_STORAGE_KEY && event.key !== null) return;
      const pending = unpersistedChoices.get(win);
      if (pending?.choice === 'granted' && pending.raw === null) unpersistedChoices.delete(win);
    }, true);
    unpersistedWatchers.add(win);
  } catch {
    // Cửa sổ không có sự kiện (Node test): chỉ còn so nội dung storage.
  }
}

/** Listener theo từng cửa sổ: `removeItem` không bắn `storage` trên chính tab vừa xoá, nên thu hồi phải báo thẳng. */
const revocationListeners = new WeakMap();

/**
 * Đăng ký việc hiện lại thanh đồng ý khi chính tab này thu hồi. Trả hàm gỡ đăng ký.
 * Listener chỉ cập nhật giao diện; không gọi lại `getConsent`/`revokeAnalyticsConsent`.
 * @param {any} win
 * @param {() => void} listener
 */
export function onConsentRevoked(win, listener) {
  let listeners = revocationListeners.get(win);
  if (!listeners) {
    listeners = new Set();
    revocationListeners.set(win, listeners);
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * `analytics_storage` mà gtag của cửa sổ này đang giữ (xem `CONSENT_STATE_PROPERTY`); `null` là mặc định từ chối của
 * script <head>.
 * @param {any} [win]
 * @returns {'granted' | 'denied' | null}
 */
export function appliedConsent(win = pageWindow()) {
  const state = win?.[CONSENT_STATE_PROPERTY];
  return state === 'granted' || state === 'denied' ? state : null;
}

/**
 * Một đường thu hồi: hạ Consent Mode về `denied`, xoá cookie `_ga*`, gỡ khóa đã lưu và báo cho thanh đồng ý của chính
 * cửa sổ này. Gọi khi phát hiện hết hạn và khi storage không còn lựa chọn hợp lệ mà gtag vẫn đang `granted`. Lần sau
 * trên cùng cửa sổ chỉ xoá cookie, trừ khi gtag lại đang `granted`.
 * Xoá khóa theo kiểu so-rồi-xoá THEO NỘI DUNG: khi người gọi đưa `observedRaw` (chuỗi storage lúc quyết định thu hồi),
 * chỉ `removeItem` và thu hồi nếu storage vẫn giữ đúng chuỗi đó. Storage đã khác (tab khác vừa ghi lựa chọn mới hoặc xoá
 * khóa) thì quyết định dựa trên dữ liệu cũ: không xoá, không thu hồi, trả `false` để người gọi đọc lại. Không xét giá trị
 * mới hợp lệ hay không ở đây: bản ghi tab khác vừa ghi có `at` theo đồng hồ lúc ghi, có thể lớn hơn `now` người gọi đã chụp,
 * và so theo thời gian sẽ coi nó là "tương lai" rồi xoá mất lựa chọn mới.
 * @param {any} [win]
 * @param {string | null} [observedRaw] giá trị storage người gọi đã đọc; bỏ qua thì luôn xoá
 * @returns {boolean} đã thu hồi (`false` khi storage đã đổi khác `observedRaw`)
 */
export function revokeAnalyticsConsent(win = pageWindow(), observedRaw = undefined) {
  if (!win) return false;
  if (observedRaw !== undefined) {
    const current = readStoredRaw(win);
    if (current !== STORAGE_UNREADABLE && current !== observedRaw) return false;
  }
  const first = !revokedWindows.has(win) || appliedConsent(win) === 'granted';
  revokedWindows.add(win);
  unpersistedChoices.delete(win);
  try {
    win.localStorage.removeItem(CONSENT_STORAGE_KEY);
  } catch {
    // Không xoá được khóa (storage chặn giữa chừng): vẫn hạ Consent Mode và xoá cookie bên dưới.
  }
  if (!first) {
    deleteAnalyticsCookies(win);
    return true;
  }
  applyConsent('denied', win);
  const listeners = revocationListeners.get(win);
  if (!listeners) return true;
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // Một listener hỏng không được chặn việc thu hồi.
    }
  }
  return true;
}

/**
 * Lựa chọn đồng ý đang có hiệu lực của trình duyệt này; `null` khi chưa chọn, đã hết hạn, không hợp lệ, mơ hồ hoặc storage
 * bị chặn. Mỗi lần đọc là một lần quan sát storage (một giá trị `raw`) và mọi quyết định dựa trên đúng giá trị đó:
 *   1. lựa chọn tab này chưa lưu được (xem `unpersistedChoices`) chỉ thắng khi storage vẫn đúng `raw` nó ghim;
 *   2. storage hợp lệ (`classifyStoredConsent`) → theo storage; "denied" mà gtag đang `granted` thì áp `denied` ngay;
 *   3. còn lại là chưa đồng ý. Bản ghi hết hạn, hoặc khóa mất / không hợp lệ trong khi gtag đang `granted` →
 *      `revokeAnalyticsConsent(win, raw)` (so-rồi-xoá theo nội dung: chỉ xoá nếu storage vẫn là `raw`). Không chờ sự kiện
 *      `storage`: `removeItem` không bắn sự kiện đó trên tab đang xoá, và ở tab khác nó có thể tới sau `track`.
 * Mốc `at` không bao giờ được so với chính nó hay dùng để xếp thứ tự giữa các tab: nó chỉ phải không vượt đồng hồ của
 * tab này đọc NGAY SAU lần đọc storage (`now` người gọi chụp có thể cũ hơn lúc đọc). Storage đổi giữa lúc đọc và lúc thu
 * hồi (so-rồi-xoá trả `false`): tab khác vừa ghi, đọc lại và quyết định trên giá trị mới, với dung sai
 * `CONSENT_RACE_TOLERANCE_MS`; `at` ở tương lai hơn mức đó vẫn là không hợp lệ.
 * Storage đổi liên tục qua mọi lần đọc: không xoá gì của tab khác, hạ gtag về từ chối và trả `null` (fail-closed).
 * Storage bị chặn thì không có gì để đối chiếu: giữ lựa chọn đã áp cho lần xem này.
 * @param {any} [win]
 * @param {number} [now]
 */
export function getConsent(win = pageWindow(), now = Date.now()) {
  for (let attempt = 0; attempt < CONSENT_READ_ATTEMPTS; attempt += 1) {
    const raw = readStoredRaw(win);
    if (raw === STORAGE_UNREADABLE) return null;
    const unpersisted = unpersistedChoices.get(win);
    if (unpersisted) {
      if (unpersisted.raw === raw) return unpersisted.choice;
      unpersistedChoices.delete(win);
    }
    const latestAt = Math.max(now, Date.now()) + (attempt > 0 ? CONSENT_RACE_TOLERANCE_MS : 0);
    const state = classifyStoredConsent(raw, now, latestAt);
    if (state === 'granted' || state === 'denied') return adoptStoredChoice(state, win);
    if (state !== 'expired' && appliedConsent(win) !== 'granted') return null;
    if (revokeAnalyticsConsent(win, raw)) return null;
  }
  if (appliedConsent(win) === 'granted') applyConsent('denied', win);
  return null;
}

/**
 * Storage có lựa chọn hợp lệ: bỏ dấu thu hồi và lựa chọn chưa lưu của tab này; storage là "denied" mà gtag đang
 * `granted` thì áp `denied` ngay.
 * @param {'granted' | 'denied'} choice
 * @param {any} win
 */
function adoptStoredChoice(choice, win) {
  revokedWindows.delete(win);
  unpersistedChoices.delete(win);
  if (choice === 'denied' && appliedConsent(win) === 'granted') applyConsent('denied', win);
  return choice;
}

/** Mọi cookie của GA4 (`_ga`, `_ga_<id>`). */
const GA_COOKIE = /^_ga(?:_|$)/;

/**
 * Xoá cookie `_ga*` của domain: GA4 đặt chúng ở domain mức cao nhất cho phép (`tqccl.com`) nên thử mọi hậu tố của host
 * (có và không có dấu chấm đầu) cùng bản chỉ-host. Gọi khi người dùng rút lại đồng ý và khi lựa chọn đã lưu hết hạn.
 * @param {any} [win]
 */
export function deleteAnalyticsCookies(win = pageWindow()) {
  try {
    const doc = win.document;
    const labels = String(win.location.hostname).split('.');
    const domains = [''];
    for (let at = 0; at < labels.length - 1; at += 1) {
      const domain = labels.slice(at).join('.');
      domains.push(`;domain=${domain}`, `;domain=.${domain}`);
    }
    for (const entry of String(doc.cookie).split(';')) {
      const name = entry.split('=')[0].trim();
      if (!GA_COOKIE.test(name)) continue;
      for (const domain of domains) doc.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/${domain}`;
    }
  } catch {
    // Cookie bị chặn hoặc không có document: không còn gì để xoá.
  }
}

/**
 * Ghi lựa chọn đồng ý và báo Consent Mode (`analytics_storage` thôi; quảng cáo luôn từ chối). Rút lại đồng ý thì xoá luôn
 * cookie `_ga*`. Trang không bật GA thì không làm gì và trả `false`. Storage bị chặn vẫn áp lựa chọn cho lần xem này.
 * Không ghi được nhưng đọc được (storage đầy): xem `writeStoredChoice` để biết lần ghi có bị tab khác chen không.
 *   - Không ai chen: lựa chọn này là thao tác cuối cùng, nhớ nó (ghim vào giá trị storage chính tab này để lại) và áp.
 *   - Có tab khác ghi/xoá khóa giữa chừng: thứ tự giữa hai lựa chọn mơ hồ. "denied" vẫn nhớ và áp (thắng mọi mơ hồ);
 *     "granted" thì bỏ, theo storage như mọi tab khác đang thấy (chỉ `granted` hợp lệ trong storage mới là đồng ý), và trả
 *     `false` khi storage không có lựa chọn hợp lệ để thanh đồng ý ở lại hỏi tiếp.
 * @param {'granted' | 'denied'} choice
 * @param {any} [win]
 * @param {number} [now]
 * @returns {boolean} đã có lựa chọn hiệu lực sau lần bấm này
 */
export function setConsent(choice, win = pageWindow(), now = Date.now()) {
  if ((choice !== 'granted' && choice !== 'denied') || !isAnalyticsEnabled(win)) return false;
  revokedWindows.delete(win);
  unpersistedChoices.delete(win);
  const failure = writeStoredChoice(win, JSON.stringify({ v: CONSENT_VERSION, choice, at: now }));
  if (failure && failure.observed !== STORAGE_UNREADABLE) {
    if (!failure.uncontended && choice === 'granted') {
      const effective = getConsent(win, Math.max(now, Date.now()));
      if (effective && effective !== appliedConsent(win)) applyConsent(effective, win);
      return effective !== null;
    }
    rememberUnpersistedChoice(win, choice, failure.observed);
  }
  applyConsent(choice, win);
  return true;
}

/**
 * Ghi bản ghi lựa chọn. `setItem` ném (thường là `QuotaExceededError`) thì gỡ bản ghi cũ rồi thử lại một lần: `removeItem`
 * không cần thêm chỗ, và bản ghi cũ trái với lựa chọn vừa bấm không được ở lại để tab khác hoặc lần tải trang sau (script
 * <head>) đọc nhầm, ví dụ cũ "granted" mà người dùng vừa bấm Từ chối.
 * Vẫn hỏng thì so giá trị storage cuối (`observed`) với giá trị mà CHÍNH các thao tác của tab này phải để lại: `null` nếu
 * gỡ được, còn không thì giá trị đọc trước khi gỡ. Khác nhau nghĩa là tab khác đã ghi/xoá khóa trong lúc tab này đang ghi.
 * @param {any} win
 * @param {string} value
 * @returns {null | {observed: string | null | typeof STORAGE_UNREADABLE, uncontended: boolean}} `null` khi đã ghi được
 */
function writeStoredChoice(win, value) {
  try {
    win.localStorage.setItem(CONSENT_STORAGE_KEY, value);
    return null;
  } catch {
    // Thử lại bên dưới.
  }
  let expected = readStoredRaw(win);
  try {
    win.localStorage.removeItem(CONSENT_STORAGE_KEY);
    expected = null;
  } catch {
    // Không gỡ được: storage phải còn đúng giá trị vừa đọc.
  }
  try {
    win.localStorage.setItem(CONSENT_STORAGE_KEY, value);
    return null;
  } catch {
    const observed = readStoredRaw(win);
    return { observed, uncontended: observed !== STORAGE_UNREADABLE && observed === expected };
  }
}

/**
 * Báo `gtag('consent', 'update', …)` theo `choice` (không ghi storage) và ghi lại vào `CONSENT_STATE_PROPERTY`;
 * `'denied'` xoá cookie `_ga*`. Dùng khi tab khác đổi lựa chọn.
 * @param {'granted' | 'denied'} choice
 * @param {any} [win]
 */
export function applyConsent(choice, win = pageWindow()) {
  try {
    win[CONSENT_STATE_PROPERTY] = choice;
    win.gtag('consent', 'update', { analytics_storage: choice });
  } catch {
    // Analytics không được làm hỏng trang.
  }
  if (choice === 'denied') deleteAnalyticsCookies(win);
}

/**
 * Chỉ giữ tham số hợp lệ cho GA4: khóa là chuỗi, giá trị là chuỗi (cắt 100 ký tự), số hữu hạn hoặc boolean.
 * @param {Record<string, unknown>} params
 */
export function sanitizeParams(params) {
  /** @type {Record<string, string | number | boolean>} */
  const clean = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (typeof value === 'string') clean[key] = value.slice(0, PARAM_VALUE_MAX);
    else if (typeof value === 'number' && Number.isFinite(value)) clean[key] = value;
    else if (typeof value === 'boolean') clean[key] = value;
  }
  return clean;
}

/**
 * Sự kiện mang chữ do người dùng gõ. Khi từ chối hoặc chưa chọn, Consent Mode vẫn để gtag gửi tín hiệu không cookie kèm
 * tham số của MỌI sự kiện, nên loại sự kiện này bị chặn từ đây (không gửi gì) cho tới khi có lựa chọn "granted".
 */
const CONSENT_ONLY_EVENTS = Object.freeze(['search']);

/**
 * Gửi một sự kiện tuỳ chỉnh tới GA4. Người gọi không kiểm đồng ý: Consent Mode quyết định gtag gửi gì, riêng sự kiện nằm
 * trong `CONSENT_ONLY_EVENTS` (`search`, chữ tự do) thì chính hàm này bỏ khi chưa có lựa chọn "granted" còn hạn. Mọi sự kiện
 * đều đọc `getConsent` trước: lựa chọn hết hạn thì thu hồi ngay trên tab này và không gửi gì cho tới khi có lựa chọn mới.
 * Trang không bật GA (host ngoài `ANALYTICS_CONFIG.hosts`, trang quản trị, chưa có gtag) thì không làm gì; không bao giờ ném
 * lỗi. Tham số chỉ mang id công khai/enum, không email, tên, tài khoản, nội dung kho, ảnh hay chữ tự do (ngoại lệ duy nhất:
 * từ khóa Tra cứu đã debounce của `search`, chỉ khi đã đồng ý).
 * @param {string} name
 * @param {Record<string, string | number | boolean>} [params]
 */
export function track(name, params = {}) {
  try {
    const win = pageWindow();
    if (typeof name !== 'string' || !name || !isAnalyticsEnabled(win)) return;
    const choice = getConsent(win);
    if (revokedWindows.has(win)) return;
    if (CONSENT_ONLY_EVENTS.includes(name) && choice !== 'granted') return;
    win.gtag('event', name, sanitizeParams(params));
  } catch {
    // Analytics không được làm hỏng tính năng đang chạy.
  }
}
