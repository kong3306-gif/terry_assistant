import { speak } from "./tts.js";
import { renderWeatherCard } from "./weather-card.js";
import { renderStockCard } from "./stock-card.js";

export const socket = io();

const chatBox = document.querySelector(".chat-box");

let streamingBuffer = "";
let streamingStarted = false;


/* ========================
   메시지 전송
======================== */

export function sendMessage(input, appendUserMessage) {

  const text = input.value.trim();
  if (!text) return;

  appendUserMessage(
    text,
    new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false }),
    new Date().toISOString().slice(0,10)
  );

  socket.emit("user_message", text);

  input.value = "";
}

/* ========================
   스트리밍 시작
======================== 

socket.on("assistant_stream_start", (data) => {

  window.speechSynthesis?.cancel?.();

  streamingBuffer = "";
  streamingStarted = false;

  const row = document.createElement("div");
  row.className = "message assistant";
  row.dataset.streamId = data.streamId;

  const bubbleRow = document.createElement("div");
  bubbleRow.className = "bubble-row";

  const content = document.createElement("div");
  content.className = "message-content";

  content.innerHTML = `
    <div class="typing-indicator">
      <span></span>
      <span></span>
      <span></span>
    </div>
  `;

  const timeSpan = document.createElement("span");
  timeSpan.className = "message-time";

  bubbleRow.appendChild(content);
  bubbleRow.appendChild(timeSpan);
  row.appendChild(bubbleRow);

  chatBox.appendChild(row);

  row.dataset.startTime = Date.now();
  row.dataset.waitTyping = "true";

  setTimeout(() => {
    row.dataset.waitTyping = "false";
  }, 700);

}); */


/* ========================
   스트리밍 중
======================== 

socket.on("assistant_stream_delta", (data) => {

  const row = document.querySelector(`[data-stream-id="${data.streamId}"]`);
  if (!row) return;

  const contentEl = row.querySelector(".message-content");
  if (!contentEl) return;

  const showDelay = 1200;

  setTimeout(() => {

    if (contentEl.querySelector(".typing-indicator")) {
      contentEl.innerHTML = "";
    }

    contentEl.textContent += data.delta;

    streamingBuffer += data.delta;

    if (!streamingStarted && streamingBuffer.length > 20) {
      speak(streamingBuffer);
      streamingStarted = true;
    }

    chatBox.scrollTop = chatBox.scrollHeight;

  }, showDelay);

}); */


/* ========================
   스트리밍 종료
======================== 

socket.on("assistant_stream_end", (data) => {

  const row = document.querySelector(`[data-stream-id="${data.streamId}"]`);
  if (!row) return;

  const contentEl = row.querySelector(".message-content");

  // typing indicator 제거
  contentEl.innerHTML = "";

  // 최종 텍스트 출력
  contentEl.textContent = streamingBuffer;

  speak(streamingBuffer);

  const timeSpan = row.querySelector(".message-time");
  timeSpan.textContent = formatChatTime();

  chatBox.scrollTop = chatBox.scrollHeight;

}); */


/* ========================
   일반 메시지 수신
======================== */

export function initSocket(chatBox, appendAssistantMessage) {

  socket.off("assistant_message");

  socket.on("assistant_message", (msg) => {

    let bubbleRow = null;

    // 🔥 typing 말풍선이 있으면 새로 만들지 않음
    const typingRow = document.querySelector('[data-stream-id]');

    if (msg.text && !msg.card) {

      if (typingRow) {
        bubbleRow = typingRow.querySelector(".bubble-row");
      } else {
        bubbleRow = appendAssistantMessage(msg.text, msg.time);
      }

      speak(msg.text);
    }

    if (msg.card) {

      if (!bubbleRow) {
        bubbleRow = appendAssistantMessage("", msg.time);
      }

      const row = bubbleRow.closest(".message");

      if (row) {
        row.classList.add("card-message");
      }

      if (msg.type === "weather") {
        renderWeatherCard(msg.card, bubbleRow);
      }

      else if (msg.type === "stock") {
        renderStockCard(msg.card, bubbleRow);
      }

    }

    setTimeout(() => {
      chatBox.scrollTop = chatBox.scrollHeight;
    }, 50);

  });

}