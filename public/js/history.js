let lastDateLabel = "";

export async function loadChatFromServer(deps) {

  lastDateLabel = "";

  const {
    chatBox,
    input,
    appendUserMessage,
    appendAssistantMessage,
    renderWeatherCard,
    renderStockCard
  } = deps;

  try {

    const res = await fetch("/history", { cache: "no-store" });
    if (!res.ok) return;

    const data = await res.json();
    const history = Array.isArray(data?.history) ? data.history : [];

    chatBox.innerHTML = "";

    for (const msg of history) {

      if (msg.sender === "user") {
        appendUserMessage(msg.text || msg, msg.time, msg.date);
        continue;
      }

      if (msg.sender === "assistant") {

        let bubbleRow = null;

        const text = msg.text || "";
        if (text) {
          if (text) {
            bubbleRow = appendAssistantMessage(text, msg.time, msg.date);
          }
        }

        if (msg.card) {

          let row = null;

          if (!bubbleRow) {
            bubbleRow = appendAssistantMessage("", msg.time, msg.date);
            row = bubbleRow.closest(".message");
          } else {
            row = bubbleRow.closest(".message");
          }

          row.classList.add("card-message");

          const cardType = msg.card?.type || msg.type;

          if (cardType === "weather") {
            renderWeatherCard(msg.card, bubbleRow);
          }
          else if (cardType === "stock") {
            renderStockCard(msg.card, bubbleRow);
          }
        }

        continue;
      }
    }

    setTimeout(() => {

      chatBox.scrollTop = chatBox.scrollHeight;

      if (input) {
        input.focus();
      }

    }, 50);

  } catch (e) {
    console.error(e);
  }

}