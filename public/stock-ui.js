// ---- Stock Quote Card / Chart UI (append to your existing script.js) ----
// Required globals from your existing code:
// - socket (socket.io client)
// - chatBox (chat container element). If you use a different variable, replace it below.

(function () {
  function getChatBox() {
    if (typeof chatBox !== "undefined") return chatBox;
    return document.getElementById("chat-box");
  }

  socket.on("stock_quote", (p) => {
    const box = getChatBox();
    if (!box) return;

    const card = document.createElement("div");
    const dirClass = p.direction === "up" ? "stock-up" : p.direction === "down" ? "stock-down" : "stock-flat";
    card.className = `stock-card ${dirClass}`;

    const arrow = p.direction === "up" ? "▲" : p.direction === "down" ? "▼" : "–";
    const diffAbs = Math.abs(Number(p.diff ?? 0));
    const rateText = (typeof p.rate === "number")
      ? ` (${(p.diff >= 0 ? "+" : "-")}${p.rate.toFixed(2)}%)`
      : "";

    card.innerHTML = `
      <div class="stock-title">${p.name} (${p.code})</div>
      <div class="stock-price">${Number(p.price).toLocaleString("ko-KR")}원</div>
      <div class="stock-diff">${arrow} ${diffAbs.toLocaleString("ko-KR")}원${rateText}</div>
      <div class="stock-meta">${p.market} · ${p.time} 기준</div>
    `;

    box.appendChild(card);
    box.scrollTop = box.scrollHeight;
  });

  socket.on("stock_chart", (p) => {
    const box = getChatBox();
    if (!box) return;
    if (typeof Chart === "undefined") {
      const warn = document.createElement("div");
      warn.className = "stock-card stock-flat";
      warn.textContent = "Chart.js가 로드되지 않았어요. index.html에 Chart.js CDN을 추가해 주세요.";
      box.appendChild(warn);
      return;
    }

    const wrap = document.createElement("div");
    wrap.className = "stock-chart-wrap";

    const title = document.createElement("div");
    title.className = "stock-title";
    title.textContent = `${p.name} (${p.code}) 차트`;
    wrap.appendChild(title);

    const canvas = document.createElement("canvas");
    wrap.appendChild(canvas);

    box.appendChild(wrap);
    box.scrollTop = box.scrollHeight;

    new Chart(canvas, {
      type: "line",
      data: {
        labels: p.labels,
        datasets: [{
          label: "종가",
          data: p.closes,
          borderWidth: 2,
          tension: 0.25,
          pointRadius: 0
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          y: {
            ticks: {
              callback: (v) => Number(v).toLocaleString("ko-KR")
            }
          }
        }
      }
    });
  });
})();
