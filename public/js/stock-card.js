export function renderStockCard(d, bubbleRow) {

  if (!d || !bubbleRow) return;

  const content = bubbleRow.querySelector(".message-content");

  const price = Number(d.price || 0).toLocaleString("ko-KR");
  const change = Number(d.change || 0).toLocaleString("ko-KR");
  const percent = Number(d.percent || 0).toFixed(2);

  function getSessionFromIssuedAt() {

    if (!d.issuedAt) return "장마감";

    const dt = new Date(d.issuedAt);
    const day = dt.getDay();

    // 주말
    if (day === 0 || day === 6) return "장마감";

    const hh = dt.getHours();
    const mm = dt.getMinutes();

    const minutes = hh * 60 + mm;

    if (minutes < 540) return "장전";
    if (minutes < 900) return "장중";

    return "장마감";
  }

  const direction =
    d.change > 0 ? "up" :
    d.change < 0 ? "down" : "flat";

  const arrow =
    d.change > 0 ? "▲" :
    d.change < 0 ? "▼" : "-";

  const issued = (() => {

    if (!d.issuedAt) return "";

    const dt = new Date(d.issuedAt);

    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth()+1).padStart(2,"0");
    const dd = String(dt.getDate()).padStart(2,"0");

    const hh = String(dt.getHours()).padStart(2,"0");
    const mi = String(dt.getMinutes()).padStart(2,"0");

    return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;

  })();

  const html = `

<div class="stock-card">

  <div class="stock-row-1">
    <span class="stock-name">${d.name}</span>
    <span class="stock-code">${d.code}</span>
    <span class="stock-market">${d.market || ""}</span>
  </div>

  <div class="stock-row-2">
    <span class="stock-price">${price}</span>

    <span class="stock-change ${direction}">
      ${arrow} ${change} (${percent}%)
    </span>
  </div>

  <div class="stock-prev">
    ${issued} ${getSessionFromIssuedAt()}
  </div>

</div>

`;

  content.insertAdjacentHTML("beforeend", html);

}