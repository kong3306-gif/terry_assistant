export function norm(str) {
  return (str ?? "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/\(주\)|주식회사|㈜/g, "");
}
