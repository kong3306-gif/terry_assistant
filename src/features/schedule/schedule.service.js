// src/features/schedule/schedule.service.js
import { readJson, writeJson } from "../../core/jsonStore.js";
import { nowIso, getKstParts, kstDateKeyFromParts } from "../../core/time.js";


function normalizeDateKey(input) {
  const s = String(input || "").trim();
  // If already YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const y = iso[1];
    const m = String(Number(iso[2])).padStart(2, "0");
    const d = String(Number(iso[3])).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  // Accept YYYY.MM.DD or YYYY/MM/DD
  const m2 = s.match(/^(\d{4})[./](\d{1,2})[./](\d{1,2})$/);
  if (m2) {
    const y = m2[1];
    const m = String(Number(m2[2])).padStart(2, "0");
    const d = String(Number(m2[3])).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  // Accept "YYYY년 M월 D일"
  const m3 = s.match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  if (m3) {
    const y = m3[1];
    const m = String(Number(m3[2])).padStart(2, "0");
    const d = String(Number(m3[3])).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return s;
}

/**
 * Schedule schema:
 * { id, dateKey:'YYYY-MM-DD', hour, minute, title, createdAt, updatedAt? }
 */
export function createScheduleService({ scheduleFile, memoryService }) {
  const { listMemory } = memoryService || {};

  async function listSchedule() {
    return await readJson(scheduleFile, []);
  }

  async function addSchedule(item) {
    const list = await readJson(scheduleFile, []);
    list.push(item);
    await writeJson(scheduleFile, list);
    return item;
  }

  function parseScheduleSaveCommand(text) {
    const t = String(text || "").trim();

    const intent =
      /(일정|스케줄).*(추가|등록|잡아|넣어|저장)/.test(t) ||
      /(추가|등록|잡아|넣어|저장).*(일정|스케줄)/.test(t);
    if (!intent) return null;

    const m = t.match(
      /(\d{1,2})\s*월\s*(\d{1,2})\s*일(?:\s*(오전|오후))?\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?\s*(.+)$/
    );
    if (!m) return null;

    const month = Number(m[1]);
    const day = Number(m[2]);
    const ampm = m[3] || "";
    let hour = Number(m[4]);
    const minute = m[5] ? Number(m[5]) : 0;
    const titleRaw = String(m[6] || "").trim();

    const title =
      titleRaw
        .replace(/(일정|스케줄)/g, "")
        .replace(/(추가|등록|잡아줘|잡아|넣어줘|넣어|저장해줘|저장)/g, "")
        .trim() || "일정";

    if (ampm === "오후" && hour < 12) hour += 12;
    if (ampm === "오전" && hour === 12) hour = 0;

    const nowKst = getKstParts(new Date());
    const year = nowKst.year;

    const dateKey = kstDateKeyFromParts({ year, month, day });
    return {
      id: `s_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      dateKey,
      hour,
      minute,
      title,
      createdAt: nowIso(),
    };
  }

  function parseScheduleQuery(text) {
    if (!text) return null;
    if (!/일정|스케줄/.test(text)) return null;

    const t = String(text).replace(/\s+/g, "");

    if (t.includes("오늘")) return { type: "today" };
    if (t.includes("내일")) return { type: "tomorrow" };
    if (t.includes("이번주")) return { type: "thisweek" };

    const m = t.match(/(\d{1,2})월(\d{1,2})일/);
    if (m) return { type: "date", month: Number(m[1]), day: Number(m[2]) };

    if (t.includes("일정")) return { type: "all" };
    return null;
  }

  function formatScheduleItem(item) {
    const hh = String(item.hour).padStart(2, "0");
    const mm = String(item.minute).padStart(2, "0");
    return `${hh}:${mm} ${item.title}`;
  }

  function getDateKeyOffset(daysOffset) {
    const now = new Date();
    const k = getKstParts(now);
    const base = new Date(Date.UTC(k.year, k.month - 1, k.day, 0, 0, 0));
    const shifted = new Date(base.getTime() + daysOffset * 24 * 60 * 60 * 1000);
    const sp = getKstParts(shifted);
    return kstDateKeyFromParts({ year: sp.year, month: sp.month, day: sp.day });
  }

  function getThisWeekRangeKeys() {
    const now = new Date();
    const k = getKstParts(now);
    const local = new Date(Date.UTC(k.year, k.month - 1, k.day, 0, 0, 0));
    const dayOfWeek = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", weekday: "short" }).format(new Date());
    const map = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const dow = map[dayOfWeek] ?? 0;
    const mondayOffset = (dow === 0 ? -6 : 1 - dow);

    const monday = new Date(local.getTime() + mondayOffset * 24 * 60 * 60 * 1000);
    const sunday = new Date(monday.getTime() + 6 * 24 * 60 * 60 * 1000);

    const mp = getKstParts(monday);
    const sp = getKstParts(sunday);

    return {
      startKey: kstDateKeyFromParts({ year: mp.year, month: mp.month, day: mp.day }),
      endKey: kstDateKeyFromParts({ year: sp.year, month: sp.month, day: sp.day }),
    };
  }

  async function answerScheduleFromMemoryFallback(userText) {
    const q = parseScheduleQuery(userText);
    if (!q) return null;

    if (typeof listMemory !== "function") return null;
    const mem = await listMemory();
    if (!mem.length) return null;

    const nowKst = getKstParts(new Date());
    const toMdKey = (month, day) => `${Number(month)}월 ${Number(day)}일`;
    const normalize = (s) => String(s || "").replace(/\s+/g, "");

    let targetMd = null;

    if (q.type === "today") targetMd = toMdKey(nowKst.month, nowKst.day);
    else if (q.type === "tomorrow") {
      const key = getDateKeyOffset(1);
      const [, m, d] = key.split("-").map(Number);
      targetMd = toMdKey(m, d);
    } else if (q.type === "date") targetMd = toMdKey(q.month, q.day);
    else if (q.type === "all") {
      const hits = mem
        .filter((m) => /(\d{1,2})\s*월\s*(\d{1,2})\s*일/.test(m.key))
        .slice(-50)
        .map((m) => `${m.key} ${m.value}`)
        .slice(0, 10);
      return hits.length ? `메모리에 저장된 일정입니다.\n${hits.join("\n")}` : null;
    } else {
      return null;
    }

    const hit = mem.find((m) => normalize(m.key) === normalize(targetMd));
    if (!hit) {
      if (q.type === "today") return "오늘은 등록된 일정이 없습니다.";
      if (q.type === "tomorrow") return "내일은 등록된 일정이 없습니다.";
      if (q.type === "date") return `${q.month}월 ${q.day}일은 등록된 일정이 없습니다.`;
      return null;
    }

    if (q.type === "today") return `오늘은 ${hit.value} 입니다.`;
    if (q.type === "tomorrow") return `내일은 ${hit.value} 입니다.`;
    if (q.type === "date") return `${q.month}월 ${q.day}일은 ${hit.value} 입니다.`;
    return null;
  }

  async function answerFromScheduleIfPossible(userText) {
    const query = parseScheduleQuery(userText);
    if (!query) return null;

    const list = await listSchedule();
    if (!list.length) {
      const fb = await answerScheduleFromMemoryFallback(userText);
      if (fb) return fb;
      return "등록된 일정이 없습니다.";
    }

    const nowKst = getKstParts(new Date());
    const year = nowKst.year;

    let filtered = [];

    if (query.type === "today") {
      const key = getDateKeyOffset(0);
      filtered = list.filter((s) => s.dateKey === key);
      if (!filtered.length) return "오늘은 등록된 일정이 없습니다.";
      filtered.sort((a, b) => (a.hour * 60 + a.minute) - (b.hour * 60 + b.minute));
      return `오늘 일정입니다.\n${filtered.map(formatScheduleItem).join("\n")}`;
    }

    if (query.type === "tomorrow") {
      const key = getDateKeyOffset(1);
      filtered = list.filter((s) => s.dateKey === key);
      if (!filtered.length) return "내일은 등록된 일정이 없습니다.";
      filtered.sort((a, b) => (a.hour * 60 + a.minute) - (b.hour * 60 + b.minute));
      return `내일 일정입니다.\n${filtered.map(formatScheduleItem).join("\n")}`;
    }

    if (query.type === "thisweek") {
      const { startKey, endKey } = getThisWeekRangeKeys();
      filtered = list.filter((s) => s.dateKey >= startKey && s.dateKey <= endKey);
      if (!filtered.length) return "이번 주에는 등록된 일정이 없습니다.";

      filtered.sort(
        (a, b) =>
          a.dateKey.localeCompare(b.dateKey) ||
          (a.hour * 60 + a.minute) - (b.hour * 60 + b.minute)
      );

      const grouped = {};
      for (const it of filtered) {
        grouped[it.dateKey] = grouped[it.dateKey] || [];
        grouped[it.dateKey].push(it);
      }

      const lines = [];
      Object.keys(grouped)
        .sort()
        .forEach((key) => {
          lines.push(`${key} 일정`);
          grouped[key].forEach((it) => lines.push(`- ${formatScheduleItem(it)}`));
        });

      return `이번 주 일정입니다.\n${lines.join("\n")}`;
    }

    if (query.type === "date") {
      const key = kstDateKeyFromParts({ year, month: query.month, day: query.day });
      filtered = list.filter((s) => s.dateKey === key);
      if (!filtered.length) return `${query.month}월 ${query.day}일은 등록된 일정이 없습니다.`;

      filtered.sort((a, b) => (a.hour * 60 + a.minute) - (b.hour * 60 + b.minute));

      if (filtered.length === 1) {
        const s = filtered[0];
        const ampm = s.hour < 12 ? "오전" : "오후";
        const hour12 = s.hour % 12 === 0 ? 12 : s.hour % 12;
        const minuteText = s.minute > 0 ? ` ${s.minute}분` : "";

        let cleanTitle = String(s.title || "")
          .replace(/해놔|해 놔|등록해줘|등록해줘요|알려줘|알려줘요|해줘|해 주세요|해줘요/gi, "")
          .trim();

        return `${query.month}월${query.day}일 ${ampm}${hour12}시${minuteText} ${cleanTitle}입니다.`;
      }

      const lines = filtered.map((s) => {
        const ampm = s.hour < 12 ? "오전" : "오후";
        const hour12 = s.hour % 12 === 0 ? 12 : s.hour % 12;
        const minuteText = s.minute > 0 ? ` ${s.minute}분` : "";
        return `- ${ampm}${hour12}시${minuteText} ${s.title}`;
      });

      return `${query.month}월${query.day}일 일정입니다.\n${lines.join("\n")}`;
    }

    if (query.type === "all") {
      const todayKey = kstDateKeyFromParts({ year: nowKst.year, month: nowKst.month, day: nowKst.day });
      const upcoming = list
        .filter((s) => s.dateKey >= todayKey)
        .sort(
          (a, b) =>
            a.dateKey.localeCompare(b.dateKey) ||
            (a.hour * 60 + a.minute) - (b.hour * 60 + b.minute)
        )
        .slice(0, 10);

      if (!upcoming.length) return "앞으로 등록된 일정이 없습니다.";
      const lines = upcoming.map((s) => `${s.dateKey} ${formatScheduleItem(s)}`);
      return `다가오는 일정입니다.\n${lines.join("\n")}`;
    }

    return null;
  }

  function parseScheduleDeleteCommand(text) {
    const t = String(text || "").trim();
    if (!/(삭제|지워|제거|취소)/.test(t)) return null;

    const md = t.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(.+?)\s*(일정|스케줄)?\s*(삭제|지워|제거|취소)/);
    if (!md) return null;

    const month = Number(md[1]);
    const day = Number(md[2]);
    const title = String(md[3] || "").trim();
    return { month, day, title };
  }

  function parseScheduleUpdateCommand(text) {
    const t = String(text || "").trim();
    if (!/(수정|변경|바꿔)/.test(t)) return null;

    const m = t.match(
      /(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(.+?)\s*(일정|스케줄)?\s*(을|를)?\s*(.+?)\s*(으로|로)\s*(수정|변경|바꿔)/
    );
    if (!m) return null;

    const month = Number(m[1]);
    const day = Number(m[2]);
    const fromTitle = String(m[3] || "").trim();
    const toTitle = String(m[6] || "").trim();
    return { month, day, fromTitle, toTitle };
  }

  function parseScheduleTimeUpdateCommand(text) {
    const t = String(text || "").trim();
    if (!/(시간).*(변경|수정|바꿔)/.test(t)) return null;

    const m = t.match(
      /(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(.+?)\s*(일정|스케줄)?\s*시간.*?(오전|오후)?\s*(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/
    );
    if (!m) return null;

    const month = Number(m[1]);
    const day = Number(m[2]);
    const title = String(m[3] || "").trim();
    const ampm = m[5] || "";
    let hour = Number(m[6]);
    const minute = m[7] ? Number(m[7]) : 0;

    if (ampm === "오후" && hour < 12) hour += 12;
    if (ampm === "오전" && hour === 12) hour = 0;

    return { month, day, title, hour, minute };
  }

  async function deleteScheduleByDateTitle({ month, day, title }) {
    const list = await listSchedule();
    if (!list.length) return { deleted: 0 };

    const nowKst = getKstParts(new Date());
    const year = nowKst.year;
    const key = kstDateKeyFromParts({ year, month, day });

    const before = list.length;
    const next = list.filter((s) => {
      if (s.dateKey !== key) return true;
      if (!title) return false;
      return !String(s.title || "").includes(title);
    });

    await writeJson(scheduleFile, next);
    return { deleted: before - next.length };
  }

  async function updateScheduleTitleByDate({ month, day, fromTitle, toTitle }) {
    const list = await listSchedule();
    if (!list.length) return { updated: 0 };

    const nowKst = getKstParts(new Date());
    const year = nowKst.year;
    const key = kstDateKeyFromParts({ year, month, day });

    let updated = 0;
    const next = list.map((s) => {
      if (s.dateKey === key && String(s.title || "").includes(fromTitle)) {
        updated++;
        return { ...s, title: toTitle, updatedAt: nowIso() };
      }
      return s;
    });

    await writeJson(scheduleFile, next);
    return { updated };
  }

  async function updateScheduleTime({ month, day, title, hour, minute }) {
    const list = await listSchedule();
    if (!list.length) return { updated: 0 };

    const nowKst = getKstParts(new Date());
    const year = nowKst.year;
    const key = kstDateKeyFromParts({ year, month, day });

    let updated = 0;
    const next = list.map((s) => {
      if (s.dateKey === key && String(s.title || "").includes(title)) {
        updated++;
        return { ...s, hour, minute, updatedAt: nowIso() };
      }
      return s;
    });

    await writeJson(scheduleFile, next);
    return { updated };
  }

  return {
    listSchedule,
    addSchedule,
    parseScheduleSaveCommand,
    parseScheduleDeleteCommand,
    parseScheduleUpdateCommand,
    parseScheduleTimeUpdateCommand,
    deleteScheduleByDateTitle,
    updateScheduleTitleByDate,
    updateScheduleTime,
    answerFromScheduleIfPossible,
  };
}
