import { lookup } from "node:dns/promises";
import { request } from "node:https";
import ipaddr from "ipaddr.js";

const known = [
  {
    names: ["telnet", "telnet holding", "groupe telnet"],
    title: "Groupe TELNET",
    url: "https://groupe-telnet.com/fr/about-us/",
    text: "Le groupe TELNET présente ses activités d’ingénierie et retrace le développement de ses filiales en Tunisie.",
  },
  {
    names: ["vermeg", "vermeg tunisie"],
    title: "VERMEG",
    url: "https://www.vermeg.com/about-us/",
    text: "VERMEG développe des solutions logicielles destinées aux institutions financières.",
  },
  {
    names: ["tunisie telecom", "tunisie télécom"],
    title: "Tunisie Telecom",
    url: "https://www.tunisietele.com/pages/acces-a-linformation.html",
    text: "Tunisie Telecom est la Société Nationale des Télécommunications de Tunisie.",
  },
];
function plain(html) {
  return html
    .replace(
      /<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi,
      " ",
    )
    .replace(/<[^>]*>/g, " ")
    .replace(
      /&(?:nbsp|amp|quot|apos|lt|gt|#39|#8217);/gi,
      (v) =>
        ({
          "&nbsp;": " ",
          "&amp;": "&",
          "&quot;": '"',
          "&apos;": "'",
          "&lt;": "<",
          "&gt;": ">",
          "&#39;": "'",
          "&#8217;": "’",
        })[v.toLowerCase()],
    )
    .replace(/\s+/g, " ")
    .trim();
}
function publicAddress(address) {
  const ip = ipaddr.parse(address);
  return (
    ip.range() === "unicast" &&
    (ip.kind() === "ipv4" || ip.match(ipaddr.parse("2000::"), 3))
  );
}
async function readSite(input, signal, hops = 0) {
  const url = new URL(input);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !/^[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z]{2,}$/i.test(url.hostname)
  )
    throw Error("Indiquez une adresse HTTPS publique du site de l’organisme.");
  const ips = (await lookup(url.hostname, { all: true })).filter((ip) =>
    publicAddress(ip.address),
  );
  if (!ips.length)
    throw Error("Cette adresse ne correspond pas à un site public.");
  const ip = ips.find((a) => a.family === 4) || ips[0];
  // Connect to the validated address and retain the hostname for TLS and HTTP.
  const result = await new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: ip.address,
        port: 443,
        servername: url.hostname,
        path: url.pathname + url.search,
        headers: {
          Host: url.host,
          "User-Agent": "BeSmartPFE/1.0",
          Accept: "text/html",
        },
        agent: false,
        signal,
      },
      (res) => {
        if (
          [301, 302, 303, 307, 308].includes(res.statusCode) &&
          res.headers.location
        ) {
          const next = new URL(res.headers.location, url);
          res.destroy();
          return resolve({ next: next.href });
        }
        if (
          res.statusCode !== 200 ||
          !/text\/html|application\/xhtml/i.test(
            res.headers["content-type"] || "",
          )
        ) {
          res.destroy();
          return reject(
            Error("La page publique de la société n’est pas lisible."),
          );
        }
        const chunks = [];
        let length = 0;
        res.on("data", (buf) => {
          chunks.push(buf);
          length += buf.length;
          if (length >= 400000) {
            resolve({ html: Buffer.concat(chunks).toString("utf8") });
            res.destroy();
          }
        });
        res.on("end", () =>
          resolve({ html: Buffer.concat(chunks).toString("utf8") }),
        );
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end();
  });
  if (result.next) {
    if (hops >= 3)
      throw Error("Trop de redirections. Indiquez la page finale.");
    return readSite(result.next, signal, hops + 1);
  }
  const html = result.html,
    title = plain(
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || url.hostname,
    );
  const meta = (html.match(/<meta\b[^>]+>/gi) || []).find((t) =>
    /(?:name|property)\s*=\s*["'](?:og:description|description)["']/i.test(t),
  );
  const desc = plain(
    meta
      ?.match(/content\s*=\s*"([^"]+)"|content\s*=\s*'([^']+)'/i)
      ?.slice(1)
      .find(Boolean) || "",
  );
  const paragraph = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => plain(m[1]))
    .find((t) => t.length > 65 && !/cookie|consent|newsletter/i.test(t));
  const text = (desc.length >= 35 ? desc : paragraph) || "";
  if (!text)
    throw Error(
      "Aucune description exploitable. Essayez la page de présentation de la société.",
    );
  return {
    title: title.slice(0, 180),
    text: text.slice(0, 850),
    url: url.href,
    checked: new Date().toISOString().slice(0, 10),
  };
}
export async function researchCompany(name, site, language) {
  if (site) return [await readSite(site, AbortSignal.timeout(8500))];
  const exact = known.find((k) =>
    k.names.includes(name.toLowerCase().trim().replace(/[.]$/, "")),
  );
  if (exact)
    return [
      {
        title: exact.title,
        url: exact.url,
        text: exact.text,
        checked: "2026-12-10",
      },
    ];
  const lang = language === "en" ? "en" : "fr";
  const q = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrsearch: name,
    gsrlimit: "3",
    prop: "extracts|info",
    inprop: "url",
    exintro: "1",
    explaintext: "1",
    exsentences: "2",
  });
  const r = await fetch("https://" + lang + ".wikipedia.org/w/api.php?" + q, {
    headers: {
      "User-Agent": "BeSmartPFE/1.0 (https://besmart-one.vercel.app)",
    },
    signal: AbortSignal.timeout(6500),
  });
  if (!r.ok)
    throw Error(
      "Recherche par nom indisponible. Indiquez le site officiel de la société.",
    );
  const data = await r.json();
  return (data.query?.pages || [])
    .filter((p) => p.extract && p.fullurl)
    .map((p) => ({
      title: p.title,
      text: p.extract.slice(0, 850),
      url: p.fullurl,
      checked: new Date().toISOString().slice(0, 10),
    }));
}
