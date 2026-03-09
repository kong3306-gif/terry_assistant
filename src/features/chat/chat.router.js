/* =========================================================
   chat.router.js  (FEATURES-BASED UNIFIED)
========================================================= */

import { getWeatherSummary } from "../weather/weatherService.js";
import { isDocumentQuestion, searchDocument } from "../documents/search.service.js";
import { makeTodayBriefing } from "../briefing/briefing.service.js";
import { getKstParts, kstDateKeyFromParts } from "../../core/time.js";
import { saveNewsMemory, getNewsByIndex } from "../news/news.memory.js";
import { getGoogleNews } from "../news/news.service.js";


export function createChatRouter(deps) {
  const {
    io,
    appendChat,

    // memory
    parseMemorySaveCommand,
    saveMemory,
    looksLikeMemoryQuestion,
    answerFromMemoryIfPossible,

    // schedule
    answerFromScheduleIfPossible,

    // documents
    handleDocSearchOrQa,

    // weather
    extractCityFromWeatherText,
    getWeekendWeatherKorean,
    getWeatherKorean,
    getCurrentWeatherKorean,

    // stock
    handleStockQuery,

    // web
    shouldAutoWebSearch,
    tavilySearch,

    // streaming
    streamPlainAndSaveAssistantReply,
    streamAndSaveAssistantReply,

    // abort
    AbortController,
  } = deps;

  const __inflightRef = { value: false };
  const __abortRef = { value: null };

  function isStockIntent(t) {
    return /(주가|주식|현재가|시세|종가|시가|고가|저가|가격|ticker|stock)/i.test(
      String(t || "")
    );
  }

  function isWeatherIntent(t) {
    return /(날씨|기온|최저기온|최고기온|강수|미세먼지|공기질|weather)/i.test(
      String(t || "")
    );
  }

  function detectIntent(msg) {

    // 0️⃣ 뉴스 (웹검색보다 먼저)
    if (/^(오늘.*뉴스|경제뉴스|뉴스 알려)/i.test(String(msg || ""))) return "news";

    // 1️⃣ 날씨
    if (isWeatherIntent(msg)) return "weather";

    // 2️⃣ 주가
    if (isStockIntent(msg)) return "stock";

    // 3️⃣ 기억 저장
    if (parseMemorySaveCommand?.(msg)) return "memory_save";

    // 4️⃣ 일정
    if (/(일정|스케줄|약속|알람|리마인더|추가|등록|삭제|취소)/.test(msg)) return "schedule";

    // 5️⃣ 문서 (🔥 memory보다 먼저)
    if (
      /(회칙|문서|조항|내용|규정|회장|부회장|총무|임원|공평회)/.test(msg)
    ) {
      return "document";
    }

    // 6️⃣ 기억 조회
    if (looksLikeMemoryQuestion?.(msg)) return "memory_get";

    // 7️⃣ 자동차 페인트 검색
    if (/(페인트|도색|색상코드|컬러코드|페인트코드)/.test(msg)) {
      return "carpaint";
    }

    // 8️⃣ 웹검색
    if (shouldAutoWebSearch?.(msg)) return "web";

    return "gpt";
  }


  async function emitAssistantSaved(text) {
    const saved = await appendChat("assistant", text);
    io.emit("assistant_message", saved);
  }

  return async function chatRouter(_socket, payload) {
    const _inflight = __inflightRef;
    const _abort = __abortRef;

    if (_inflight.value) {
      try { _abort.value?.abort?.(); } catch {}
      _inflight.value = false;
    }
    _inflight.value = true;

    try {
      if (_abort?.value) {
        try { _abort.value.abort(); } catch {}
      }
      _abort.value = AbortController ? new AbortController() : null;

      const msg =
        typeof payload === "string"
          ? payload.trim()
          : String(payload?.text || "").trim();
      
          const intent = detectIntent(msg);
          console.log("🔥 INTENT:", intent);

      if (!msg) return;

      

      /* ========================
         사용자 저장
      ======================== */
      const savedUser = await appendChat("user", {
        text: msg,
        date: kstDateKeyFromParts(getKstParts())
      });
      io.emit("user_message_saved", savedUser);

      /* ========================
        🔥 오늘 브리핑
      ======================== */

      if (/오늘.*브리핑/.test(msg)) {

        const result = await makeTodayBriefing({
          getWeatherSummary,
          answerFromScheduleIfPossible
        });

        await streamPlainAndSaveAssistantReply({
          io,
          text: result,
          abortSignal: _abort?.value?.signal
        });

        return;
      }

      /* ========================
        1) 일정
      ======================== */
      if (
        intent === "schedule" &&
        !/(\d[\d,]*)\s*원/.test(msg) &&
        !/(삼성|전자|주가|주식|시제|종목|종가|시가|코스피|코스닥)/.test(msg)
      ) {
        const schedAuto = await answerFromScheduleIfPossible(msg);

        if (schedAuto) {
          const saved = await appendChat("assistant", schedAuto);
          io.emit("assistant_message", saved);
          return;
        }
      }

      /* ========================
         2) 기억 저장
      ======================== */
      if (intent === "memory_save") {
        console.log("MEMORY CHECK:", parseMemorySaveCommand?.(msg));
        const memCmd = parseMemorySaveCommand(msg);
        if (memCmd) {
          await saveMemory(memCmd.key, memCmd.value);
          await emitAssistantSaved("네, 기억할게요.");
          return;
        }
      }

      /* ========================
         3) 기억 조회
      ======================== */
      if (intent === "memory_get") {

      const memHit = await answerFromMemoryIfPossible?.(msg);

      if (memHit) {
        await streamPlainAndSaveAssistantReply({
          io,
          text: memHit,
          abortSignal: _abort?.value?.signal,
        });
        return;
      }

      console.log("⚠️ memory miss → gpt fallback");

      // 🔥 먼저 웹검색
      let web = "";
      try {
        web = await tavilySearch?.(msg);
      } catch(e) {
        console.log("WEB SEARCH FAIL:", e.message);
      }

      await streamAndSaveAssistantReply({
        io,
        userText: msg,
        webContext: `현재 날짜는 ${new Date().toLocaleDateString("ko-KR",{year:"numeric",month:"long",day:"numeric",weekday:"long"})} 입니다.\n${web || ""}`,
        abortSignal: _abort?.value?.signal,
      });

      return;
    }

      /* ========================
         4) 문서 QA
      ======================== */
      if (intent === "document") {
        const docAnswer = await handleDocSearchOrQa?.(msg);

        console.log("📄 DOC_ANSWER_LEN:", docAnswer?.length || 0);

        if (docAnswer) {
          await streamPlainAndSaveAssistantReply({
            io,
            text: docAnswer,
            abortSignal: _abort?.value?.signal,
          });
          return;
        }
      }

      /* ========================
        5) 날씨
      ======================== */
      if (intent === "weather") {

        /* ------------------------
          1️⃣ 모드 판별
        ------------------------ */

        let mode = "current";

        if (/내일/.test(msg)) mode = "tomorrow";
        else if (/주말|이번주말/.test(msg)) mode = "weekend";
        else if (/오늘|현재|지금/.test(msg)) mode = "current";


        /* ------------------------
          2️⃣ 지역 추출
        ------------------------ */

        let place = extractCityFromWeatherText(msg) || "서울";

        // 동 이름만 들어온 경우 서울 자동 보정
        if (/동$/.test(place) && !place.includes(" ")) {
          place = "서울 " + place;
        }


        /* ------------------------
          3️⃣ 날씨 조회
        ------------------------ */

        const result = await getWeatherSummary(place, process.env, mode);

        console.log("🔥 weather result:", result);

        if (!result || !result.ok) {

          const saved = await appendChat("assistant", {
            text: "날씨 정보를 가져오지 못했어요."
          });

          io.emit("assistant_message", saved);
          return;
        }


        /* ------------------------
          4️⃣ 텍스트 생성
        ------------------------ */

        let weatherText = "";


        /* 현재 날씨 */

        if (result.mode === "current") {

          weatherText =
            `현재 ${result.location} 날씨는 ${result.condition}이고 ` +
            `기온은 ${result.temp}도, 체감온도는 ${result.feels}도이며 ` +
            `공기질은 ${result.air}입니다.`;
        }


        /* 내일 날씨 */

        else if (result.mode === "tomorrow") {

          if (result.error === "NO_FORECAST") {

            weatherText =
              `내일 ${result.location} 날씨 예보 데이터를 아직 가져오지 못했습니다.`;

          } else {

            weatherText =
              `내일 ${result.location} 날씨는 ${result.condition}이며 ` +
              `최저기온은 ${result.min}도, 최고기온은 ${result.max}도이고 ` +
              `공기질은 ${result.air}입니다.`;
          }
        }


        /* 주말 날씨 */

        else if (result.mode === "weekend") {

          if (result.error === "NO_FORECAST") {

            weatherText =
              `${result.location} 주말 날씨 예보 데이터를 아직 가져오지 못했습니다.`;

          } else {

            weatherText =
              `이번주말 ${result.location} 날씨는 ` +
              `토요일은 ${result.sat.cond} 최저기온 ${result.sat.min}도 최고기온 ${result.sat.max}도이고 ` +
              `일요일은 ${result.sun.cond} 최저기온 ${result.sun.min}도 최고기온 ${result.sun.max}도로 예상됩니다.`;
          }
        }


        /* ------------------------
          5️⃣ 텍스트 말풍선
        ------------------------ */

        if (!weatherText) {
          weatherText = "날씨 정보를 불러왔지만 텍스트 생성에 실패했습니다.";
        }

        await streamPlainAndSaveAssistantReply({
          io,
          text: weatherText,
          abortSignal: _abort?.value?.signal,
        });


        /* ------------------------
          6️⃣ 카드 출력
        ------------------------ */

        const cardSaved = await appendChat("assistant", {
          type: "weather",
          card: result,
          date: kstDateKeyFromParts(getKstParts())
        });

        io.emit("assistant_message", cardSaved);

        return;
      }


      /* ========================
        6) 주가
      ======================== */
      if (intent === "stock") {

        const result = await handleStockQuery?.(msg);

        if (!result || !result.text) {
          const saved = await appendChat("assistant", {
            text: "주가 데이터를 가져오지 못했어요."
          });
          io.emit("assistant_message", saved);
          return;
        }

        // 1️⃣ 텍스트 먼저
        await streamPlainAndSaveAssistantReply({
          io,
          text: result.text,
          abortSignal: _abort?.value?.signal,
        });

        // 2️⃣ 카드 (있을 때만)
        if (result.card) {
          const cardSaved = await appendChat("assistant", {
            type: "stock",
            card: result.card,
            date: kstDateKeyFromParts(getKstParts())
          });

          io.emit("assistant_message", cardSaved);
        }

        return;
      }

      /* ========================
        7) 뉴스
      ======================== */
      
      // 상세 뉴스
      const newsDetailMatch = msg.match(/(\d+)\s*번/);

      if (newsDetailMatch) {

        const idx = Number(newsDetailMatch[1]);

        const news = getNewsByIndex(idx);

        if (!news) {
          await streamPlainAndSaveAssistantReply({
            io,
            text: "먼저 뉴스 목록을 보여주세요.",
            abortSignal: _abort?.value?.signal
          });
          return;
        }

        await streamAndSaveAssistantReply({
          io,
          userText: `다음 뉴스 내용을 자세히 설명해줘.

        기사 제목:
        ${news.title}

        조건
        - 기사 내용을 자연스럽게 자세히 설명
        - 마지막 줄에는 반드시 아래 형식을 그대로 출력

        (출처: ${news.source})`,
          abortSignal: _abort?.value?.signal
        });

        return;
      }


      if (intent === "news") {

        console.log("📰 REAL NEWS MODE");

        const newsList = await getGoogleNews(msg);

        saveNewsMemory(newsList);

        const newsText = newsList
          .map((n, i) => `${i + 1}️⃣ ${n.title}\n(출처: ${n.source})`)
          .join("\n\n");

        await streamPlainAndSaveAssistantReply({
          io,
          text: newsText,
          abortSignal: _abort?.value?.signal
        });

        return;
      }

      /* ========================
        8) MEMORY 조회
      ======================== */

      const memAnswer = await memory.answerFromMemoryIfPossible(msg);

      if (memAnswer) {

        await appendChat("assistant", memAnswer);

        io.emit("assistant_message", {
          text: memAnswer,
          time: new Date().toISOString()
        });

        return;

      }

      /* ========================
        9) 웹검색
      ======================== */
      if (intent === "web") {

        console.log("🔥 WEB SEARCH TRIGGERED:", msg);

        const web = await tavilySearch?.(msg);

        await streamAndSaveAssistantReply({
          io,
          userText: msg,
          webContext: web || "",
          abortSignal: _abort?.value?.signal,
        });

        return;
      }

      /* ========================
        10) 오늘 브리핑
      ======================== */

      if (/오늘.*브리핑/.test(msg)) {

        const result = await makeTodayBriefing({
          getWeatherSummary,
          answerFromScheduleIfPossible
        });

        await streamPlainAndSaveAssistantReply({
          io,
          text: result,
          abortSignal: _abort?.value?.signal,
        });

        return;
      }

      /* ========================
         11) 기본 GPT
      ======================== */
      if (intent === "gpt") {

        const now = new Date().toLocaleString("ko-KR", {
          timeZone: "Asia/Seoul"
        });

        const prompt = `
      현재 한국 시간: ${now}

      사용자 질문:
      ${msg}

      현재 날짜 기준으로 답하세요.
      `;

        await streamAndSaveAssistantReply({
          io,
          userText: `당신은 AI 비서 Terry입니다.
          주인님 이름은 공태영이고 주인님 와이프는 김은주, 큰아들은 공시현 작은아들은 공승현입니다.
          항상 한국어로 공손하게 말하십시오.

          ${prompt}`,
          abortSignal: _abort?.value?.signal,
        });
      }

    } catch (e) {
      console.error("user_message error:", e);
      await emitAssistantSaved("죄송해요 주인님, 서버에서 오류가 발생했어요.");
    } finally {
      __inflightRef.value = false;
    }
  };
}