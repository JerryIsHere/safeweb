(function (root) {
  "use strict";

  function unwrapRedirectParameters(value) {
    let current = value;
    for (let depth = 0; depth < 5; depth += 1) {
      let parsed;
      try { parsed = new URL(current); } catch { break; }
      const embedded = ["url", "u", "next", "redirect", "target", "continue", "dest", "destination"]
        .map((key) => parsed.searchParams.get(key))
        .find((candidate) => candidate && /^https?:\/\//iu.test(candidate));
      if (!embedded || embedded === current) break;
      current = embedded;
    }
    return current;
  }

  function summarizeDnsReplies(entries) {
    const recordTypes = { A: 1, AAAA: 28, MX: 15, NS: 2, CNAME: 5 };
    const replies = Object.fromEntries(entries);
    const records = {};
    const responseCodes = {};
    Object.entries(recordTypes).forEach(([name, type]) => {
      const reply = replies[name];
      if (reply) responseCodes[name] = Number(reply.status);
      records[name] = entries.flatMap(([, entry]) => entry?.answers || [])
        .filter((answer) => answer.type === type)
        .map((answer) => answer.data);
    });
    const codes = Object.values(responseCodes);
    const allLookupsFailed = codes.length === 0;
    const hasDestination = ["A", "AAAA", "CNAME"].some((name) => records[name]?.length);
    const nxdomain = codes.includes(3);
    const completeLookups = ["A", "AAAA", "CNAME"].every((name) =>
      responseCodes[name] === 0 || responseCodes[name] === 3);
    const domainExists = hasDestination ? true
      : !allLookupsFailed && (nxdomain || completeLookups) ? false
        : null;
    return {
      records,
      responseCodes,
      status: domainExists === true ? "resolved" : domainExists === false ? "missing" : null,
      domainExists,
      addresses: [...new Set([...(records.A || []), ...(records.AAAA || [])])],
      hasMx: Boolean(records.MX?.length),
      hasNs: Boolean(records.NS?.length),
      hasCname: Boolean(records.CNAME?.length),
      answerCount: Object.values(records).flat().length,
    };
  }

  const api = { summarizeDnsReplies, unwrapRedirectParameters };
  root.SafewebWebInspection = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
