const fs = require("fs");
const path = require("path");
const { norm } = require("../utils/normalize");

const MASTER = path.join(__dirname, "..", "data", "stocks_master.json");
let master = {};
let masterNorm = {};

function init() {
  master = JSON.parse(fs.readFileSync(MASTER, "utf-8"));
  for (const [name, code] of Object.entries(master)) {
    masterNorm[norm(name)] = code;
  }
}

function findCode(name) {

  const key = norm(name);

  // 🔥 긴 종목명부터 검색 (SK하이닉스 → SK 순서)
  const keys = Object.keys(masterNorm)
    .sort((a,b)=> b.length - a.length);

  for (const k of keys) {
    if (key.includes(k)) {
      return masterNorm[k];
    }
  }

  return null;
}

module.exports = { init, findCode };
