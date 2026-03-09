import { extractCompanyName } from "../../core/companyExtractor.js";
import { resolveStock } from "./stockResolveService.js";
import { getQuoteFormatted } from "./stockQuoteService.js";

export async function handleStockMessage(msg) {
  const company = extractCompanyName(msg);
  if (!company) return "종목을 인식하지 못했어요. 예) 삼성전자, SK텔레콤, 카카오";

  const r = await resolveStock(company);
  if (!r.ok) {
    if (r.error === "KRX_LIST") {
      return "종목 리스트를 갱신하는 중 오류가 발생했어요. 인터넷 연결/방화벽을 확인해 주세요. (임시 해결: 종목코드 6자리로 물어보기, 예: 017670 주가)";
    }
    return "종목을 인식하지 못했어요. 예) 삼성전자, SK텔레콤, 카카오";
  }

  const q = await getQuoteFormatted(r.name || company, r.code);
  return q.text;
}
