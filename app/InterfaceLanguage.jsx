"use client";
import { useEffect, useState } from "react";

const storageKey = "be-smart-interface-language";
export function useUiLanguage() {
  const [language, setLanguage] = useState("fr");
  useEffect(() => {
    function read() {
      try {
        setLanguage(localStorage.getItem(storageKey) === "en" ? "en" : "fr");
      } catch {}
    }
    const sync = (event) => {
      if (event.key === storageKey || event.key === null) read();
    };
    read();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  function choose(next) {
    if (next !== "en" && next !== "fr") return;
    setLanguage(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {}
  }
  return [language, choose];
}
export function LanguageSelector({ value, onChange }) {
  return (
    <select
      aria-label={value === "en" ? "Website language" : "Langue du site"}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      style={{
        font: "inherit",
        fontSize: ".8rem",
        fontWeight: 600,
        background: "#fff",
        color: "#463858",
        border: "1px solid #e3dceb",
        borderRadius: 8,
        padding: "6px 3px",
        width: "auto",
        minWidth: 0,
      }}
    >
      <option lang="fr" value="fr">
        Français
      </option>
      <option lang="en" value="en">
        English
      </option>
    </select>
  );
}
