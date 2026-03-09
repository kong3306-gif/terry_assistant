import axios from "axios";

export function shouldAutoWebSearch(msg) {
  const m = String(msg || "").trim();
  if (!m) return false;

  // 뉴스 / 검색
  if (/(검색|뉴스|기사|속보|이슈)/i.test(m)) return true;

  // 날짜 / 일정 / 언제 질문도 웹검색
  if (/(언제|개막|일정|발표|몇월|몇일)/i.test(m)) return true;

  return false;
}



export async function tavilySearch(query) {
  console.log("🟡 TAVILY CALLED:", query);

  const apiKey = process.env.TAVILY_API_KEY;
  console.log("🟡 TAVILY KEY:", apiKey);

  if (!apiKey) {
    console.log("❌ KEY 없음");
    return "TAVILY KEY 없음";
  }

  try {
    const { data } = await axios.post(
      "https://api.tavily.com/search",
      {
        api_key: apiKey,
        query,
        search_depth: "basic",
        include_answer: true,
        include_sources: true,
        max_results: 3,
      },
      { timeout: 15000 }
    );

    console.log("🟢 TAVILY RAW RESPONSE:", JSON.stringify(data, null, 2));

    const answer = data?.answer || "";
    if (!answer) {
      console.log("❌ answer 없음");
      return "검색 결과 answer 없음";
    }

    return `웹검색 요약:\n${answer}`;
  } catch (err) {
    console.log("❌ TAVILY ERROR:", err?.response?.data || err.message);
    return "웹검색 실패";
  }
}