import crypto from "crypto";

/**
 * 기존 포맷 Reminder:
 * {
 *   id: "r_...",
 *   title: string,
 *   dateKey: "YYYY-MM-DD",
 *   hour: number,
 *   minute: number,
 *   notifyBeforeMin: number,
 *   repeat?: { type: "none" | ... },
 *   createdAt: ISO string,
 *   firedAt: ISO string | null
 * }
 */

const KEEP_DAYS = 14;

function pad2(n) {
  return String(n).padStart(2, "0");
}

function isoNow() {
  return new Date().toISOString();
}

function makeId() {
  const r = crypto.randomBytes(6).toString("hex");
  return `r_${Date.now()}_${r}`;
}

function isValidDateKey(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function clampInt(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/** dueAt(ms) -> {dateKey,hour,minute} (KST 기준으로 변환하고 싶으면 여기 수정) */
function fromDueAt(dueAtMs) {
  const d = new Date(Number(dueAtMs));
  // ⚠️ 현재는 서버 로컬 타임존 기준
  // KST로 강제하려면 별도 변환 로직 필요(지금은 기존 시스템에 맞춰 단순 변환)
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hour = d.getHours();
  const minute = d.getMinutes();
  return {
    dateKey: `${y}-${pad2(m)}-${pad2(day)}`,
    hour,
    minute,
  };
}

/** dateKey/hour/minute/notifyBeforeMin -> 알림 울려야 하는 시각(ms) */
function computeFireAtMs(item) {
  const { dateKey, hour, minute, notifyBeforeMin } = item;
  const [y, m, d] = dateKey.split("-").map(Number);
  const base = new Date(y, (m - 1), d, hour, minute, 0, 0).getTime();
  return base - (Number(notifyBeforeMin || 0) * 60 * 1000);
}

export function createReminderService(repo) {

  async function getAll() {
    let items = await repo.list();

    const cleaned = cleanOldReminders(items);

    if (cleaned.length !== items.length) {
      await repo.saveAll(cleaned);
    }

    return cleaned.slice().sort((a, b) => {
      const ka = `${a.dateKey || ""} ${pad2(a.hour ?? 0)}:${pad2(a.minute ?? 0)}`;
      const kb = `${b.dateKey || ""} ${pad2(b.hour ?? 0)}:${pad2(b.minute ?? 0)}`;
      return ka.localeCompare(kb);
    });
  }

  async function add(payload) {
    const body = payload || {};

    let title = body.title ?? body.text;
    if (!title || !String(title).trim()) {
      const err = new Error("title(text) is required");
      err.status = 400;
      throw err;
    }
    title = String(title).trim();

    let dateKey = body.dateKey;
    let hour = body.hour;
    let minute = body.minute;

    if (!dateKey && body.dueAt != null) {
      const conv = fromDueAt(body.dueAt);
      dateKey = conv.dateKey;
      hour = conv.hour;
      minute = conv.minute;
    }

    if (!isValidDateKey(dateKey)) {
      const err = new Error("dateKey(YYYY-MM-DD) is required");
      err.status = 400;
      throw err;
    }

    hour = clampInt(hour, 0, 23, 0);
    minute = clampInt(minute, 0, 59, 0);

    const notifyBeforeMin = clampInt(body.notifyBeforeMin, 0, 24 * 60, 0);

    const repeat =
      body.repeat && typeof body.repeat === "object"
        ? body.repeat
        : { type: "none" };

    const items = await repo.list();

    const item = {
      id: makeId(),
      title,
      dateKey,
      hour,
      minute,
      notifyBeforeMin,
      repeat,
      createdAt: isoNow(),
      firedAt: null,
    };

    items.push(item);
    await repo.saveAll(items);
    return item;
  }

  async function remove(id) {
    const items = await repo.list();
    const next = items.filter((x) => x.id !== id);
    if (next.length === items.length) {
      const err = new Error("reminder not found");
      err.status = 404;
      throw err;
    }
    await repo.saveAll(next);
    return { ok: true };
  }

  async function markFired(id, firedAtIso = isoNow()) {
    const items = await repo.list();
    const idx = items.findIndex((x) => x.id === id);
    if (idx === -1) {
      const err = new Error("reminder not found");
      err.status = 404;
      throw err;
    }
    items[idx].firedAt = firedAtIso;
    await repo.saveAll(items);
    return items[idx];
  }

  async function clearFired() {
    const items = await repo.list();
    let changed = 0;
    for (const it of items) {
      if (it.firedAt) {
        it.firedAt = null;
        changed++;
      }
    }
    await repo.saveAll(items);
    return { ok: true, cleared: changed };
  }

  async function dueNow(nowMs = Date.now()) {
    const items = await repo.list();
    return items.filter((it) => {
      if (it.firedAt) return false;
      if (!isValidDateKey(it.dateKey)) return false;
      const fireAt = computeFireAtMs(it);
      return Number.isFinite(fireAt) && fireAt <= nowMs;
    });
  }

  // 🔔 자연어 일정 처리 (🔥 여기 추가)
  async function answerFromScheduleIfPossible(msg) {
    if (!msg) return null;

    /* =========================================================
   🔥 일정 추가
    ========================================================= */
    if (/추가|등록|저장/.test(msg)) {

      let dateKey = null;
      let month, day;

      /* =========================
        오늘밤 / 내일밤 처리
      ========================= */

      if (/오늘밤/.test(msg)) {

        const now = new Date();

        month = now.getMonth() + 1;
        day = now.getDate();

        dateKey =
          `${now.getFullYear()}-${pad2(month)}-${pad2(day)}`;
      }

      if (/내일밤/.test(msg)) {

        const date = new Date();
        date.setDate(date.getDate() + 1);

        month = date.getMonth() + 1;
        day = date.getDate();

        dateKey =
          `${date.getFullYear()}-${pad2(month)}-${pad2(day)}`;
      }

      /* =========================
        오늘 / 내일 처리
      ========================= */

      if (/오늘/.test(msg)) {

        const now = new Date();

        month = now.getMonth() + 1;
        day = now.getDate();

        dateKey =
          `${now.getFullYear()}-${pad2(month)}-${pad2(day)}`;
      }

      if (/내일/.test(msg)) {

        const date = new Date();
        date.setDate(date.getDate() + 1);

        month = date.getMonth() + 1;
        day = date.getDate();

        dateKey =
          `${date.getFullYear()}-${pad2(month)}-${pad2(day)}`;
      }

      /* =========================
        1️⃣ 3월 11일 형태
      ========================= */
      if (!dateKey) {

        const m = msg.match(/(\d+)월\s*(\d+)일/);
        if (m) {

          const now = new Date();
          const year = now.getFullYear();

          month = Number(m[1]);
          day = Number(m[2]);

          dateKey = `${year}-${pad2(month)}-${pad2(day)}`;

        }

      }

      /* =========================
        2️⃣ 이번주/다음주 요일 처리
      ========================= */
      const weekMatch = msg.match(/(이번주|다음주)?\s*(월|화|수|목|금|토|일)요일?/);
      if (!dateKey && weekMatch) {

        const base = new Date();
        const isNext = weekMatch[1] === "다음주";

        const weekdayMap = { 일:0, 월:1, 화:2, 수:3, 목:4, 금:5, 토:6 };
        const targetDay = weekdayMap[weekMatch[2]];

        const today = base.getDay();
        let diff = targetDay - today;

        if (diff <= 0) diff += 7;
        if (isNext) diff += 7;

        const date = new Date(base);
        date.setDate(base.getDate() + diff);

        month = date.getMonth() + 1;
        day = date.getDate();

        dateKey =
          `${date.getFullYear()}-${pad2(month)}-${pad2(day)}`;
      }

      if (!dateKey) return null;

      // 시간 처리
      const hMatch = msg.match(/(\d+)시/);
      let hour = hMatch ? Number(hMatch[1]) : 0;

      // 밤 처리
      if (/밤/.test(msg) && hour < 12) {
        hour += 12;
      }

      const title = msg
        .replace(/(오늘밤|내일밤|오늘|내일|저녁|밤)/g, "")
        .replace(/(\d+월|\d+일|\d+시|이번주|다음주|월|화|수|목|금|토|일|요일)/g, "")
        .replace(/(추가|등록|저장|일정|정|해줘)/g, "")
        .trim() || "일정";

      await add({
        title,
        dateKey,
        hour,
        minute: 0,
      });

      return `${month}월 ${day}일 ${hour ? hour + "시 " : ""}${title} 일정이 추가되었습니다.`;
    }

    /* =========================================================
   🔥 일정 삭제
    ========================================================= */
    if (/취소|삭제|지워/.test(msg)) {

      const list = await getAll();
      if (!list.length) return "등록된 일정이 없습니다.";

      // 1️⃣ 날짜 파싱 (3월 11일)
      let dateKey = null;

      const m = msg.match(/(\d+)월\s*(\d+)일/);
      if (m) {
        const now = new Date();
        const year = now.getFullYear();
        const month = Number(m[1]);
        const day = Number(m[2]);

        dateKey = `${year}-${pad2(month)}-${pad2(day)}`;
      }

      // 2️⃣ 이번주/다음주 요일 처리
      const weekMatch = msg.match(/(이번주|다음주)?\s*(월|화|수|목|금|토|일)요일?/);
      if (!dateKey && weekMatch) {
        const base = new Date();
        const isNext = weekMatch[1] === "다음주";

        const weekdayMap = { 일:0, 월:1, 화:2, 수:3, 목:4, 금:5, 토:6 };
        const targetDay = weekdayMap[weekMatch[2]];

        const today = base.getDay();
        let diff = targetDay - today;

        if (diff <= 0) diff += 7;
        if (isNext) diff += 7;

        const date = new Date(base);
        date.setDate(base.getDate() + diff);

        dateKey =
          `${date.getFullYear()}-${pad2(date.getMonth()+1)}-${pad2(date.getDate())}`;
      }

      if (!dateKey) return "삭제할 날짜를 찾지 못했습니다.";

      // 제목 키워드 추출
      const keyword = msg
        .replace(/(\d+월|\d+일|이번주|다음주|월|화|수|목|금|토|일|요일)/g, "")
        .replace(/(취소|삭제|지워|해줘|일정)/g, "")
        .trim();

      const targets = list.filter(r =>
        r.dateKey === dateKey &&
        (!keyword || r.title.includes(keyword))
      );

      if (!targets.length)
        return "해당 일정이 없습니다.";

      for (const t of targets) {
        await remove(t.id);
      }

      return `${Number(dateKey.slice(5,7))}월 ${Number(dateKey.slice(8,10))}일 ${keyword} 일정이 취소되었습니다.`;
    }


    /* =========================================================
      🔥 일정 조회
    ========================================================= */
    if (/일정|뭐야|알려/.test(msg) &&
    !/추가|등록|저장|삭제|지워|취소/.test(msg)) {

      const list = await getAll();

      /* =========================
        오늘 일정
      ========================= */

      if (/오늘/.test(msg) && !/오늘밤/.test(msg)) {

        const now = new Date();

        const dateKey =
          `${now.getFullYear()}-${pad2(now.getMonth()+1)}-${pad2(now.getDate())}`;

        const filtered = list.filter(r => r.dateKey === dateKey);

        if (!filtered.length) return "오늘 일정이 없습니다.";

        const parts = filtered.map(r =>
          `${r.hour ? (r.hour < 12 ? "오전 " + r.hour + "시 " : "오후 " + (r.hour-12 || 12) + "시 ") : ""}${r.title}`
        );

        return `오늘 일정은 ${parts.join(", ")}입니다.`;
      }

      /* =========================
        내일 일정
      ========================= */

      if (/내일/.test(msg) && !/내일밤/.test(msg)) {

        const date = new Date();
        date.setDate(date.getDate() + 1);

        const dateKey =
          `${date.getFullYear()}-${pad2(date.getMonth()+1)}-${pad2(date.getDate())}`;

        const filtered = list.filter(r => r.dateKey === dateKey);

        if (!filtered.length) return "내일 일정이 없습니다.";

        const parts = filtered.map(r =>
          `${r.hour ? r.hour + "시에 " : ""}${r.title}`
        );

        return `내일 일정은 ${parts.join(", ")}입니다.`;
      }

      /* =========================
        이번주 일정
      ========================= */

      if (/이번주/.test(msg)) {

        const now = new Date();
        const start = new Date(now);
        start.setDate(now.getDate() - now.getDay());

        const end = new Date(start);
        end.setDate(start.getDate() + 6);

        const filtered = list.filter(r => {
          const d = new Date(r.dateKey);
          return d >= start && d <= end;
        });

        if (!filtered.length) return "이번주 일정이 없습니다.";

        const parts = filtered.map(r => {
          const m = Number(r.dateKey.split("-")[1]);
          const d = Number(r.dateKey.split("-")[2]);
          return `${m}월 ${d}일 ${r.hour ? r.hour + "시 " : ""}${r.title}`;
        });

        return `이번주 일정은 ${parts.join(", ")}입니다.`;
      }

      if (!list.length) return "등록된 일정이 없습니다.";

      let targetDateKey = null;

      /* 1️⃣ 3월 11일 */
      const m = msg.match(/(\d+)월\s*(\d+)일/);
      if (m) {
        const now = new Date();
        const year = now.getFullYear();
        targetDateKey =
          `${year}-${pad2(Number(m[1]))}-${pad2(Number(m[2]))}`;
      }

      /* 2️⃣ 이번주/다음주 요일 */
      const weekMatch = msg.match(/(이번주|다음주)?\s*(월|화|수|목|금|토|일)요일?/);
      if (!targetDateKey && weekMatch) {
        const base = new Date();
        const isNext = weekMatch[1] === "다음주";

        const weekdayMap = { 일:0, 월:1, 화:2, 수:3, 목:4, 금:5, 토:6 };
        const targetDay = weekdayMap[weekMatch[2]];

        const today = base.getDay();
        let diff = targetDay - today;

        if (diff < 0) diff += 7;
        if (isNext) diff += 7;

        const date = new Date(base);
        date.setDate(base.getDate() + diff);

        targetDateKey =
          `${date.getFullYear()}-${pad2(date.getMonth()+1)}-${pad2(date.getDate())}`;
      }

      let filtered = list;

      if (targetDateKey) {
        filtered = list.filter(r => r.dateKey === targetDateKey);
      }

      if (!filtered.length) return "해당 날짜에 일정이 없습니다.";

      const month = Number(filtered[0].dateKey.split("-")[1]);
      const day = Number(filtered[0].dateKey.split("-")[2]);

      if (filtered.length === 1) {
        const r = filtered[0];
        return `${month}월 ${day}일에 ${r.title}이 있습니다.`;
      }

      // 여러개일 때
      const parts = filtered.map(r =>
        `${r.hour ? r.hour + "시에 " : ""}${r.title}`
      );

      return `${month}월 ${day}일 ${parts.join(", ")}이 있습니다.`;
    }

    return null;
  }

  return {
    getAll,
    add,
    remove,
    markFired,
    clearFired,
    dueNow,
    answerFromScheduleIfPossible,
  };
}

// 14일 지나면 일정 자동삭제
function cleanOldReminders(reminders) {

  const limit = new Date();
  limit.setDate(limit.getDate() - KEEP_DAYS);

  return reminders.filter(r => {

    const d = new Date(r.dateKey);
    return d >= limit;

  });

}

