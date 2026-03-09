export function formatStockTime() {

  const now = new Date();

  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");

  const h = now.getHours();
  const m = now.getMinutes();

  const hh = String(h).padStart(2, "0");
  const mm2 = String(m).padStart(2, "0");

  const today = `${yyyy}-${mm}-${dd}`;

  if (h > 15 || (h === 15 && m >= 0)) {
    return `${today} 15:00 장마감`;
  }

  return `${today} ${hh}:${mm2} 장중`;
}


export function formatChatTime(t) {

  if (!t) {
    const d = new Date();
    return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
  }

  const d = new Date(t);

  if (!isNaN(d.getTime())) {
    return `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
  }

  const s = String(t).trim();

  const hm = s.match(/(\d{1,2}):(\d{2})/);
  if (hm) {
    return `${hm[1].padStart(2,"0")}:${hm[2]}`;
  }

  const k = s.match(/(\d{1,2})\s*시\s*(\d{1,2})\s*분/);
  if (k) {
    return `${k[1].padStart(2,"0")}:${k[2].padStart(2,"0")}`;
  }

  const now = new Date();
  return `${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;

}