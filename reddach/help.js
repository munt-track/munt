// Help for a small model: exact arithmetic, and facts from Wikipedia.

export const crisis = text => /\b(kill(ing)? myself|suicid(e|al)|end my (own )?life|(want|wanna|going|ready) to die|wanna die|hurt(ing)? myself on purpose|cut(ting)? myself|self.?harm(ing)?)\b/i.test(text.replace(/’/g, "'"))
  ? "I'm dropping the jokes for this one. I'm a small chatbot, and you deserve a real person right now.\n\nIn the US, call or text 988, any time, free. Anywhere else, findahelpline.com lists numbers for your country. If you're in danger right now, call your local emergency number.\n\nIs there someone near you that you can tell tonight? You don't need the right words. \"I'm not okay\" is enough." : null;

const WORDS = [[/\bdivided by\b|÷/g, "/"], [/\bmultiplied by\b|\btimes\b|×|(?<=\d)\s*x\s*(?=\d)/g, "*"], [/\bplus\b/g, "+"], [/\bminus\b|[−–]/g, "-"], [/\bto the power of\b|\*\*/g, "^"], [/\bsquared\b/g, "^2"], [/\bcubed\b/g, "^3"],
  [/(?:the )?square root of (\d+(?:\.\d+)?)/g, "($1^0.5)"], [/(\d+(?:\.\d+)?)\s*(?:%|percent)\s*of\s*/g, "$1/100*"]];
// Returns the answer as text if the message is nothing but a sum, otherwise null.
export function sum(text) {
  let s = text.toLowerCase().trim().replace(/^(hey|ok|so)?[, ]*(what'?s|what is|whats|calculate|solve|how much is|work out)\s+/, "").replace(/[?=.!\s]+$/, "").replace(/(\d),(?=\d{3}\b)/g, "$1");
  for (const [re, to] of WORDS) s = s.replace(re, to);
  s = s.replace(/\s+/g, " ");
  if (s.length > 120 || !/^[\d.+\-*/^() ]+$/.test(s) || !/\d[ )]*[+\-*/^][ (]*[\d.\-]/.test(s)) return null;
  if (/^\d{1,4}([-/])\d{1,2}\1\d{1,4}$/.test(s) || /^\d+[-/]\d+$/.test(s.trim()) && !/[?=]|what|calc|solve|divided|minus/i.test(text) || /^\d+(-\d+){1,}$/.test(s)&&/^[\d-]+$/.test(text.trim())) return null; // dates, scores, phone numbers
  const t = s.match(/\d+(?:\.\d+)?|\.\d+|[+\-*/^()]/g); let i = 0;
  const atom = () => {
    if (t[i] === "-") { i++; return -power(); }
    if (t[i] === "(") { i++; const v = add(); if (t[i++] !== ")") throw 0; return v; }
    if (!/\d/.test(t[i] ?? "")) throw 0;
    return +t[i++];
  };
  const power = () => { const a = atom(); return t[i] === "^" ? (i++, a ** power()) : a; };
  const mul = () => { let a = power(); while (t[i] === "*" || t[i] === "/") a = t[i++] === "*" ? a * power() : a / power(); return a; };
  const add = () => { let a = mul(); while (t[i] === "+" || t[i] === "-") a = t[i++] === "+" ? a + mul() : a - mul(); return a; };
  try {
    const v = add();
    if (i < t.length) return null;
    if (Number.isNaN(v) || !Number.isFinite(v)) return /\/ *0/.test(s) ? "You can't divide by zero." : null;
    return (Math.abs(v) < 1e15 ? +v.toPrecision(12) : v).toLocaleString("en-US", { maximumFractionDigits: 6 });
  } catch { return null; }
}

// Asks Wikipedia only when the button is pressed: the question leaves the device then, and only then.
export async function wikipedia(question) {
  const words = question.replace(/^(who|what|when|where|why|how|which)('s|s)?\s+(is|are|was|were|did|does|do|many|much|the)?\s*/i, "").replace(/[?!.]+$/, "");
  const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({ origin: "*", action: "query", format: "json", generator: "search", gsrsearch: words.slice(0, 200), gsrlimit: 1,
    prop: "extracts|info", inprop: "url", exintro: 1, explaintext: 1, exlimit: 1, redirects: 1 });
  const res = await fetch(url, { signal: AbortSignal.timeout?.(12000) });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const page = Object.values((await res.json()).query?.pages || {})[0];
  if (!page?.extract) return null;
  const text = page.extract.replace(/\s+/g, " ");
  return { title: page.title, url: page.fullurl, text: text.length > 900 ? text.slice(0, 900).replace(/[^.]*$/, "") || text.slice(0, 900) : text };
}
