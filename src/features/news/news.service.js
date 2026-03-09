import Parser from "rss-parser";

const parser = new Parser();

export async function getGoogleNews(query = "") {

  let keyword = "한국 뉴스";

  if (/정치/.test(query)) keyword = "정치";
  else if (/경제/.test(query)) keyword = "경제";
  else if (/IT|기술/.test(query)) keyword = "IT";
  else if (/세계|국제/.test(query)) keyword = "국제";
  else if (/사회/.test(query)) keyword = "사회";

  const url =
    `https://news.google.com/rss/search?q=${encodeURIComponent(keyword)}&hl=ko&gl=KR&ceid=KR:ko`;

  const feed = await parser.parseURL(url);

  return feed.items.slice(0,3).map(item => {

  let source = item.source?.title;

  // Google News RSS는 source가 없는 경우가 많음
  if (!source && item.title.includes(" - ")) {
      source = item.title.split(" - ").pop().trim();
  }

  if (!source) source = "뉴스";

  return {
      title: item.title.split(" - ")[0].trim(), // 제목에서 언론사 제거
      source,
      link: item.link
  };

  });

}