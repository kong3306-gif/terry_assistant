/* =========================================================
   Terry Assistant - main controller
   이 파일은 전체 UI 흐름을 제어하는 컨트롤러입니다.
   ========================================================= */


/* ========================
   1️⃣ 모듈 import
======================== */

import { renderWeatherCard } from "./js/weather-card.js";
import { renderStockCard } from "./js/stock-card.js";
import { speak } from "./js/tts.js";
import { loadChatFromServer } from "./js/history.js";
import { socket, sendMessage, initSocket } from "./js/socket.js";
import { formatChatTime } from "./js/time-utils.js";


/* ========================
   2️⃣ DOM 요소
======================== */

const chatBox = document.querySelector(".chat-box");
const input = document.getElementById("chat-input");
const sendBtn = document.getElementById("send-btn");



/* ========================
   📅 날짜 구분선
======================== */

let lastDateLabel = "";

function getDateLabelFromValue(value) {
  const d = value ? new Date(value) : new Date();

  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ` +
    ["일요일","월요일","화요일","수요일","목요일","금요일","토요일"][d.getDay()];
}

function insertDateDividerFromTime(value) {

  const d = new Date(value || Date.now());

  const label =
    `${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일 ` +
    ["일요일","월요일","화요일","수요일","목요일","금요일","토요일"][d.getDay()];

  if (label === lastDateLabel) return;

  lastDateLabel = label;

  const div = document.createElement("div");
  div.className = "date-divider";
  div.textContent = label;

  chatBox.appendChild(div);
}


/* ========================
   3️⃣ 스트리밍 상태
======================== */

let streamingBuffer = "";
let streamingStarted = false;


/* ========================
   4️⃣ 아바타 생성
======================== */

function makeAvatar() {

  const img = document.createElement("img");

  img.className = "avatar";
  img.src = "/character.png";

  img.onerror = () => img.style.display = "none";

  return img;
}


/* ========================
   5️⃣ 사용자 메시지 출력
======================== */

function appendUserMessage(text, time, date) {

  insertDateDividerFromTime(date);

  const row = document.createElement("div");
  row.className = "message user";

  const bubbleRow = document.createElement("div");
  bubbleRow.className = "bubble-row";

  const content = document.createElement("div");
  content.className = "message-content";
  content.textContent = text;

  const timeSpan = document.createElement("span");
  timeSpan.className = "message-time";
  timeSpan.textContent = formatChatTime(time);

  bubbleRow.appendChild(content);
  bubbleRow.appendChild(timeSpan);

  row.appendChild(bubbleRow);

  chatBox.appendChild(row);
  chatBox.scrollTop = chatBox.scrollHeight;
}


/* ========================
   6️⃣ assistant 메시지 출력
======================== */

function appendAssistantMessage(text, time, date) {

  insertDateDividerFromTime(date);

  const row = document.createElement("div");
  row.className = "message assistant";

  const avatar = document.createElement("img");
  avatar.className = "avatar";
  avatar.src = "character.png";

  const bubbleRow = document.createElement("div");
  bubbleRow.className = "bubble-row";

  const content = document.createElement("div");
  content.className = "message-content";
  text = text.replace(/\s*(\d️⃣)/g, "<br>$1").trim();
  content.innerHTML = text;

  const timeSpan = document.createElement("span");
  timeSpan.className = "message-time";
  timeSpan.textContent = formatChatTime(time);

  bubbleRow.appendChild(content);
  bubbleRow.appendChild(timeSpan);

  row.appendChild(avatar);
  row.appendChild(bubbleRow);

  chatBox.appendChild(row);
  chatBox.scrollTop = chatBox.scrollHeight;

  return bubbleRow;   // ⭐ 이 줄 추가
}


/* ========================
   7️⃣ socket 초기화
======================== */

initSocket(chatBox, appendAssistantMessage);


/* ========================
   8️⃣ 메시지 전송 이벤트
======================== */

sendBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  sendMessage(input, appendUserMessage);
});

input?.addEventListener("keypress", e => {
  if (e.key === "Enter") {
    sendMessage(input, appendUserMessage);
  }
});


/* ========================
   9️⃣ assistant 메시지 수신
======================== */

socket.off("assistant_message");

socket.on("assistant_message", (msg) => {

  console.log("📩 assistant_message:", msg);

  let bubbleRow = null;

  /* ========================
     1️⃣ 텍스트 말풍선
  ======================== */

  if (msg.text && !msg.streamId) {

    bubbleRow = appendAssistantMessage(msg.text, msg.time, msg.date);

    const speakText = msg.text
      .replace(/\(\s*출처\s*:[^)]+\)/gi, "")
      .replace(/-\s*[^\n]+$/gm, "")   // 제목 뒤 언론사 제거
      .replace(/출처\s*:\s*[^\n]+/gi, "")
      .trim();

    speak(speakText);

  }


  /* ========================
     2️⃣ 카드 처리
  ======================== */

  if (msg.card) {

    // 텍스트 없이 카드만 오는 경우
    if (!bubbleRow) {

      bubbleRow = appendAssistantMessage("", msg.time, msg.date);

    }

    const row = bubbleRow.closest(".message");

    if (row) {

      row.classList.add("card-message");

    }


    /* ========================
       3️⃣ 카드 타입 분기
    ======================== */

    const cardType = msg.card?.type || msg.type;


    if (cardType === "weather") {

      renderWeatherCard(msg.card, bubbleRow);

    }

    else if (cardType === "stock") {

      renderStockCard(msg.card, bubbleRow);

    }

  }


  /* ========================
     4️⃣ 스크롤 자동 이동
  ======================== */

  setTimeout(() => {

    chatBox.scrollTop = chatBox.scrollHeight;

  }, 50);

});


/* ========================
   🔄 로그인 시 히스토리 로드
======================== */

socket.on("connect", () => {
  
  lastDateLabel = null;
  
  loadChatFromServer({
    chatBox,
    input,
    appendUserMessage,
    appendAssistantMessage,
    renderWeatherCard,
    renderStockCard
  });
});

/* ========================
   📄 문서 업로드
======================== */

const uploadBtn = document.getElementById("upload-btn");
const fileInput = document.getElementById("document-upload");

if (uploadBtn && fileInput) {

  uploadBtn.addEventListener("click", () => {
    fileInput.click();
  });

  fileInput.addEventListener("change", async (e) => {

    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("document", file);

    try {

      const res = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData
      });

      const data = await res.json();

      alert(data.message || "문서 업로드 완료");

    } catch (err) {

      console.error(err);
      alert("업로드 실패");

    }

  });

}

/* ========================
   📄 업로드 페이지 이동
======================== */

window.addEventListener("DOMContentLoaded", () => {

  const uploadBtn = document.getElementById("upload-btn");

  if (uploadBtn) {
    uploadBtn.addEventListener("click", () => {
      window.location.href = "/upload.html";
    });
  }

});

/* ========================
🎤 Whisper 음성 입력
======================== */

const micBtn = document.getElementById("mic-btn");
console.log("🎤 mic script loaded");

if (micBtn) {

let mediaRecorder;
let audioChunks = [];

micBtn.addEventListener("click", async () => {

  console.log("🎤 mic clicked");

  try {

    let stream;

    // 브라우저 호환 getUserMedia
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {

      stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    } else {

      const getUserMedia =
        navigator.getUserMedia ||
        navigator.webkitGetUserMedia ||
        navigator.mozGetUserMedia;

      if (!getUserMedia) {
        alert("이 브라우저는 마이크를 지원하지 않습니다.");
        return;
      }

      stream = await new Promise((resolve, reject) => {
        getUserMedia.call(navigator, { audio: true }, resolve, reject);
      });

    }

    // 모바일 호환 codec 자동 선택
    let mimeType = "";

    if (window.MediaRecorder && MediaRecorder.isTypeSupported) {

      if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
        mimeType = "audio/webm;codecs=opus";
      }
      else if (MediaRecorder.isTypeSupported("audio/webm")) {
        mimeType = "audio/webm";
      }
      else if (MediaRecorder.isTypeSupported("audio/mp4")) {
        mimeType = "audio/mp4";
      }

    }

    mediaRecorder = new MediaRecorder(
      stream,
      mimeType ? { mimeType } : {}
    );

    audioChunks = [];

    mediaRecorder.ondataavailable = (event) => {
      audioChunks.push(event.data);
    };

    mediaRecorder.onstop = async () => {

      const blob = new Blob(audioChunks, {
        type: "audio/webm"
      });

      const formData = new FormData();
      formData.append("audio", blob, "speech.webm");

      const res = await fetch("/api/stt", {
        method: "POST",
        body: formData
      });

      const data = await res.json();

      if (data.ok && data.text) {

        const inputEl = document.getElementById("chat-input");
        const sendBtn = document.getElementById("send-btn");

        if (inputEl && sendBtn) {

          inputEl.value = data.text;

          setTimeout(() => {
            sendBtn.click();
          }, 100);

        }

      }

    };

    mediaRecorder.start();
    micBtn.classList.add("recording");

    // 4초 녹음
    setTimeout(() => {
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
        micBtn.classList.remove("recording");
      }
    }, 4000);

  } catch (err) {

    console.error("Mic error:", err);
    alert("마이크 권한을 허용해주세요.");

  }

});

}
