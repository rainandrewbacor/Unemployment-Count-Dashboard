/* Thin fetch wrapper: one place for URLs + error handling. */
const Api = (() => {
  const clean = (params) => Object.entries(params).filter(([, v]) => v !== "" && v != null);

  async function get(path, params = {}) {
    const qs = new URLSearchParams(clean(params)).toString();
    const res = await fetch(`/api/${path}${qs ? "?" + qs : ""}`);
    let body = null;
    try { body = await res.json(); } catch (_) { /* non-JSON error page */ }
    if (!res.ok) throw new Error((body && body.error) || `Request failed (${res.status})`);
    return body;
  }
  const csvUrl = (params) => "/api/export.csv?" + new URLSearchParams(clean(params)).toString();

  return { get, csvUrl };
})();
