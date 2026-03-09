export function renderWeatherCard(data, bubbleRow) {

  if (!data || !bubbleRow) return;

  const content = bubbleRow.querySelector(".message-content");

  let html = "";

  /* ========================
     현재 날씨
  ======================== */

  if (data.mode === "current") {

    html = `
      <div class="stock-card">

        <div class="weather-main">

          <div class="weather-left">

            <div class="stock-row-1">
              <span class="stock-name">${data.location}</span>
            </div>

            <div class="stock-row-2">
              <span class="stock-price">${data.temp}°</span>
              <span class="stock-change flat">
                체감 ${data.feels}°
              </span>
            </div>

            <div class="stock-row-3">
              공기질 ${data.air}
            </div>

            <div class="stock-row-3">
              ${data.stamp}
            </div>

          </div>

          <div class="weather-right">
            ${data.icon ? `<img src="https:${data.icon}" alt="weather">` : ""}
            <div class="weather-condition">
              ${data.condition}
            </div>
          </div>

        </div>

      </div>
    `;
  }


  /* ========================
     내일 날씨
  ======================== */

  else if (data.mode === "tomorrow") {

    html = `
      <div class="stock-card">

        <div class="weather-main">

          <div class="weather-left">

            <div class="stock-row-1">
              <span class="stock-name">${data.location}</span>
            </div>

            <div class="stock-row-2">
              <span class="stock-price">
                ${data.min}° / ${data.max}°
              </span>
            </div>

            <div class="stock-row-3">
              공기질 ${data.air || "-"}
            </div>

            <div class="stock-row-3">
              ${data.stamp}
            </div>

          </div>

          <div class="weather-right">
            ${data.icon ? `<img src="https:${data.icon}" alt="weather">` : ""}
            <div class="weather-condition">
              ${data.condition}
            </div>
          </div>

        </div>

      </div>
    `;
  }


  /* ========================
     주말 날씨
  ======================== */

  else if (data.mode === "weekend" && data.sat && data.sun) {

    html = `
      <div class="stock-card weekend-card">

        <div class="stock-row-1">
          <span class="stock-name">${data.location}</span>
        </div>

        <div class="weekend-container">

          <div class="weekend-day">
            <div class="weekend-title">토요일</div>
            <img src="https:${data.sat.icon}" alt="">
            <div class="weekend-temp">
              ${data.sat.min}° / ${data.sat.max}°
            </div>
            <div class="weekend-condition">
              ${data.sat.cond}
            </div>
          </div>

          <div class="weekend-day">
            <div class="weekend-title">일요일</div>
            <img src="https:${data.sun.icon}" alt="">
            <div class="weekend-temp">
              ${data.sun.min}° / ${data.sun.max}°
            </div>
            <div class="weekend-condition">
              ${data.sun.cond}
            </div>
          </div>

        </div>

        <div class="stock-row-3">
          ${data.stamp}
        </div>

      </div>
    `;
  }


  content.insertAdjacentHTML("beforeend", html);

}