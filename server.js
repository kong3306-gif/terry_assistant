import express from "express";
import { Server } from "socket.io";
import dotenv from "dotenv";
dotenv.config();
import path from "path";
import https from "https";
import fs from "fs";

import { createOpenAIClient } from "./src/features/gpt/gpt.service.js";
import { createChatStore } from "./src/features/chat/chat.store.js";
import { createChatRouter } from "./src/features/chat/chat.router.js";
import { attachChatSocket } from "./src/features/chat/chat.socket.js";
import { createStreamService } from "./src/features/stream/stream.service.js";
import * as weatherService from "./src/features/weather/weather.service.js";
import { createReminderService } from "./src/features/reminder/reminder.service.js";
import { createReminderRepository } from "./src/features/reminder/reminder.repository.js";
import { createReminderController } from "./src/features/reminder/reminder.controller.js";
import { createReminderRoutes } from "./src/features/reminder/reminder.routes.js";
import { createMemoryService } from "./src/features/memory/memory.service.js";
import { shouldAutoWebSearch, tavilySearch, } from "./src/features/web/tavily.service.js";
import { createStockHandlers } from "./src/features/stock/stock.handlers.js";
import { startAlertEngine } from "./src/features/stock/stock.alert.engine.js";
import { refreshKrxSymbolCache } from "./src/features/stock/stockResolveService.js";
import documentsRouter from "./src/features/documents/documents.router.js";
import { handleDocSearchOrQa } from "./src/features/documents/doc.qa.service.js";
import { isDocumentQuestion } from "./src/features/documents/search.service.js";
import { createEmbedding } from "./src/features/documents/embedding.service.js";
import OpenAI from "openai";
import multer from "multer";
import { startMorningBriefing } from "./src/features/briefing/briefing.service.js";

const audioStorage = multer.diskStorage({
  destination: "uploads_audio/",
  filename: (req, file, cb) => {

    // 🔥 모바일에서도 확장자 유지
    const ext = path.extname(file.originalname) || ".webm";

    cb(null, Date.now() + ext);

  }
});

const audioUpload = multer({ storage: audioStorage });



await refreshKrxSymbolCache();

console.log("✅ KRX 종목 캐시 생성 완료");

const app = express();

const httpsOptions = {
  pfx: fs.readFileSync("./cert/cert.pfx"),
  passphrase: "1234"
};

const server = https.createServer(httpsOptions, app);

const io = new Server(server);

startMorningBriefing(io);


app.use(express.json());
app.use(express.static("public"));
app.use("/api/documents", documentsRouter);

/* =========================================================
   🔔 REMINDER (🔥 위치 정상화)
========================================================= */
const reminderRepository = createReminderRepository(
  path.resolve("./data/reminders.json")
);

const reminderService = createReminderService(reminderRepository);

const reminderController = createReminderController({
  reminderService,
});

app.use("/reminder", createReminderRoutes(reminderController));

/* =========================================================
   GPT
========================================================= */
const openai = createOpenAIClient(process.env.OPENAI_API_KEY);

/* =========================================================
   CHAT STORE
========================================================= */
const CHATS_FILE = path.resolve("./data/chats.json");

const chatStore = createChatStore({
  chatFile: CHATS_FILE,
});

/* =========================================================
   STREAM SERVICE
========================================================= */
const streamService = createStreamService({
  io,
  openai,
  appendChat: chatStore.appendChat,
});

/* =========================================================
   🔥 STOCK HANDLERS 생성
========================================================= */
const stockHandlers = createStockHandlers({
  io,
  appendChat: chatStore.appendChat,
});

/* =========================================================
   MEMORY
========================================================= */
const memoryService = createMemoryService({
  memoryFile: path.resolve("./data/memory.json"),
});

/* =========================================================
   CHAT ROUTER
========================================================= */
const chatRouter = createChatRouter({
  io,
  appendChat: chatStore.appendChat,

  isDocumentQuestion,

  handleDocSearchOrQa,

  streamPlainAndSaveAssistantReply:
    streamService.streamPlainAndSaveAssistantReply,

  streamAndSaveAssistantReply:
    streamService.streamAndSaveAssistantReply,

  ...weatherService,
  ...stockHandlers,

  shouldAutoWebSearch,
  tavilySearch,

  /* MEMORY 연결 ================= */
  parseMemorySaveCommand:
    memoryService.parseMemorySaveCommand,
  saveMemory:
    memoryService.saveMemory,
  looksLikeMemoryQuestion:
    memoryService.looksLikeMemoryQuestion,
  answerFromMemoryIfPossible:
    memoryService.answerFromMemoryIfPossible,

  /* 🔔 리마인더 연결 */
  answerFromScheduleIfPossible:
    reminderService.answerFromScheduleIfPossible,

  /* 🧠 기억 기능 연결 (🔥 추가) */
  parseMemorySaveCommand:
    memoryService.parseMemorySaveCommand,

  saveMemory:
    memoryService.saveMemory,

  looksLikeMemoryQuestion:
    memoryService.looksLikeMemoryQuestion,

  answerFromMemoryIfPossible:
    memoryService.answerFromMemoryIfPossible,
});

/* =========================================================
   SOCKET ATTACH
========================================================= */
attachChatSocket({
  io,
  chatStore,
  createChatRouter: () => chatRouter,
});


/* =========================================================
   HISTORY API
========================================================= */
app.get("/history", async (req, res) => {
  const history = await chatStore.loadHistory();
  res.json({ history });
});

/* =========================================================
   SERVER START
========================================================= */

server.listen(3000, () => {
  console.log("✅ Terry HTTPS 서버 실행 → https://192.168.10.26:3000");
});

startAlertEngine(io);



// 문서 로드
let docText = "";

const docPath = path.join(process.cwd(),"data","documents.json");

if (fs.existsSync(docPath)) {
  const docs = JSON.parse(fs.readFileSync(docPath,"utf8"));

  if (docs.length > 0) {
    docText = docs.map(d => d.text).join("\n");
  }
}

const uploadDir = path.join(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {

    // 🔥 모바일 호환 확장자 강제 지정
    const safeName = Date.now() + ".webm";

    cb(null, safeName);

  }
});

const upload = multer({ storage });


/* ==============================
   🎤 STT audio upload
================================ */

const audioDir = path.join(process.cwd(), "uploads_audio");

if (!fs.existsSync(audioDir)) {
  fs.mkdirSync(audioDir);
}




import pdf from "pdf-parse";

app.post("/upload", upload.single("document"), async (req, res) => {

  if (!req.file) {
    return res.status(400).json({ ok:false });
  }

  try {

    const filePath = path.join(uploadDir, req.file.filename);

    let text = "";

    if (req.file.mimetype === "application/pdf") {

      const dataBuffer = fs.readFileSync(filePath);
      const pdfData = await pdf(dataBuffer);

      text = pdfData.text;

      const chunks = text.split(/\n+/).filter(t => t.trim().length > 20);

      const vectorPath = path.join(process.cwd(),"data","vector_store.json");

      let vectors = [];

      if (fs.existsSync(vectorPath)) {
        vectors = JSON.parse(fs.readFileSync(vectorPath,"utf8"));
      }

      for (const chunk of chunks) {

        const embedding = await createEmbedding(chunk);

        vectors.push({
          text: chunk,
          embedding,
          source: req.file.originalname
        });

      }

      fs.writeFileSync(vectorPath, JSON.stringify(vectors,null,2));

      const docPath = path.join(process.cwd(),"data","documents.json");

      let docs = [];

      if (fs.existsSync(docPath)) {
        docs = JSON.parse(fs.readFileSync(docPath,"utf8"));
      }

      docs.push({
        filename: req.file.filename,
        text: text
      });

      fs.writeFileSync(docPath, JSON.stringify(docs,null,2));

    }

    console.log("📄 문서텍스트 일부:");
    console.log(text.substring(0,500));

    res.json({
      ok: true,
      filename: req.file.filename
    });

  } catch(err) {

    console.error(err);

    res.status(500).json({
      ok:false
    });

  }

});


/* ==============================
   🎤 Whisper STT API (추가)
================================ */

//const audioUpload = multer({ dest: "uploads_audio/" });

app.post("/api/stt", audioUpload.single("audio"), async (req, res) => {

  try {

    const result = await openai.audio.transcriptions.create({
      file: fs.createReadStream(req.file.path),
      model: "whisper-1",
      language: "ko"
    });

    fs.unlinkSync(req.file.path);

    res.json({
      ok: true,
      text: result.text
    });

  } catch (err) {

    console.error("STT error:", err);

    res.status(500).json({
      ok:false
    });

  }

});