"use client";
import { interfaceText } from "../lib/interface-copy";
import { useId, useState } from "react";
import { Search, GraduationCap, BookOpen, Check } from "lucide-react";
import {
  schools,
  schoolFor,
  schoolName,
  programName,
  programKey,
  canonical,
  normalize,
  validSelection,
} from "../lib/catalog";
const labels = new Map(
  schools.map((s) => {
    const words = canonical(s.name).split(" ");
    const acronym = words.map((t) => t[0]).join("");
    return [
      s.id,
      normalize(
        [
          s.name,
          s.university,
          s.sector,
          acronym,
          words
            .slice(0, -1)
            .map((t) => t[0])
            .join(""),
        ].join(" "),
      ),
    ];
  }),
);
function Picker({
  label,
  value,
  options,
  onPick,
  placeholder,
  customPrefix,
  disabled,
  uiLanguage,
}) {
  const t = interfaceText(uiLanguage);
  const [open, O] = useState(false),
    [q, Q] = useState(""),
    id = useId();
  const selected = options.find((o) => o.key === value);
  const display =
    selected?.name || (value?.startsWith("libre:") ? value.slice(6) : "");
  const tokens = normalize(q).split(" ").filter(Boolean);
  const matches = options.filter((o) =>
    tokens.every((t) => o.find.includes(t)),
  );
  function pick(k) {
    onPick(k);
    O(false);
    Q("");
  }
  return (
    <div className="picker">
      <label htmlFor={id}>{label}</label>
      <div className="picker-input">
        <Search size={16} />
        <input
          id={id}
          disabled={disabled}
          autoComplete="off"
          value={open ? q : display}
          placeholder={placeholder}
          aria-expanded={open}
          aria-controls={id + "-choices"}
          onFocus={() => {
            O(true);
            Q("");
          }}
          onChange={(e) => {
            Q(e.target.value);
            O(true);
          }}
          onBlur={(e) => {
            if (!e.currentTarget.closest(".picker").contains(e.relatedTarget))
              O(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              O(false);
              e.currentTarget.blur();
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              document
                .getElementById(id + "-choices")
                ?.querySelector("button")
                ?.focus();
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (matches.length === 1) pick(matches[0].key);
            }
          }}
        />
      </div>
      {open && (
        <div
          id={id + "-choices"}
          className="picklist"
          onBlur={(e) => {
            if (!e.currentTarget.closest(".picker").contains(e.relatedTarget))
              O(false);
          }}
        >
          {matches.slice(0, 45).map((o) => (
            <button key={o.key} type="button" onClick={() => pick(o.key)}>
              <span>{o.name}</span>
              <small>{o.detail}</small>
            </button>
          ))}
          {matches.length > 45 && (
            <small>
              {t("Affinez votre recherche pour voir les autres résultats.")}
            </small>
          )}
          {q.trim().length >= 2 &&
            !options.some((o) => normalize(o.name) === normalize(q)) && (
              <button
                type="button"
                className="custom-option"
                onClick={() => pick("libre:" + q.trim().slice(0, 220))}
              >
                {customPrefix} « {q.trim()} »
                <small>{t("Parcours déclaré · conseils généraux")}</small>
              </button>
            )}
          {!matches.length && !q.trim() && (
            <small>{t("Saisissez le nom de votre parcours.")}</small>
          )}
        </div>
      )}
    </div>
  );
}
const options = schools.map((s) => ({
  key: s.id,
  name: s.name,
  detail: [s.university, s.sector].filter(Boolean).join(" · "),
  find: labels.get(s.id),
}));
export function SelectSection({ section, track, change, uiLanguage = "fr" }) {
  const t = interfaceText(uiLanguage);
  const s = schoolFor(section);
  return (
    <div className="selectors profile-selectors">
      <Picker
        uiLanguage={uiLanguage}
        label={t("Établissement")}
        value={section}
        options={options}
        placeholder={t("Rechercher une faculté, un institut…")}
        customPrefix={t("Utiliser l’établissement")}
        onPick={(id) => change(id, id === section ? track : "")}
      />
      <Picker
        uiLanguage={uiLanguage}
        key={section}
        label={t("Diplôme et filière")}
        value={track}
        disabled={!section}
        options={(s?.programs || []).map((p) => ({
          key: programKey(p),
          name: p.name,
          detail: p.degree,
          find: normalize(p.degree + " " + p.name),
        }))}
        placeholder={
          section
            ? t("Rechercher votre formation…")
            : t("Choisissez votre établissement")
        }
        customPrefix={t("Utiliser la filière")}
        onPick={(key) => change(section, key)}
      />
    </div>
  );
}
