import fs from "fs";
import path from "path";

const ALERTS_FILE = path.resolve("./data/stock_alerts.json");

function loadAlerts() {
  try {
    if (!fs.existsSync(ALERTS_FILE)) return [];
    return JSON.parse(fs.readFileSync(ALERTS_FILE, "utf-8"));
  } catch {
    return [];
  }
}

function saveAlerts(alerts) {
  fs.writeFileSync(ALERTS_FILE, JSON.stringify(alerts, null, 2));
}

function makeAlertId() {
  return `sa_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function normalizeAlert(a) {
  if (!a || typeof a !== "object") return null;

  if (a.code && a.targetPrice) {
    return {
      id: a.id || makeAlertId(),
      code: String(a.code),
      name: String(a.name || a.code),
      targetPrice: Number(a.targetPrice),
      createdAt: a.createdAt || new Date().toISOString(),
    };
  }

  if (a.ticker && a.target) {
    const code = String(a.ticker)
      .replace(/\.KS$/i, "")
      .replace(/\.KQ$/i, "");

    return {
      id: a.id || makeAlertId(),
      code,
      name: String(a.name || code),
      targetPrice: Number(a.target),
      createdAt: a.createdAt || new Date().toISOString(),
    };
  }

  return null;
}

export function startAlertEngine(io) {
  setInterval(async () => {
    const alerts = loadAlerts()
      .map(normalizeAlert)
      .filter(Boolean);

    if (!alerts.length) return;

    const remaining = [];

    for (const alert of alerts) {
      try {
        const { getQuoteRaw } = await import(
          "../../../services/stockQuoteService.js"
        );

        const raw = await getQuoteRaw(alert.name, alert.code);

        if (!raw?.ok || typeof raw.price !== "number") {
          remaining.push(alert);
          continue;
        }

        if (raw.price >= alert.targetPrice) {
          const streamId = `alert_${Date.now()}`;

          io.emit("assistant_stream_start", { streamId });

          const msg =
            `📈 ${alert.name}이 ${Number(alert.targetPrice).toLocaleString("ko-KR")}원에 도달했습니다.\n` +
            `현재가 ${Number(raw.price).toLocaleString("ko-KR")}원`;

          io.emit("assistant_stream_delta", { streamId, delta: msg });
          io.emit("assistant_stream_end", { streamId });
        } else {
          remaining.push(alert);
        }

      } catch {
        remaining.push(alert);
      }
    }

    saveAlerts(remaining);

  }, 30000);
}