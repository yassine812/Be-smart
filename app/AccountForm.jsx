"use client";
import { useState } from "react";

export default function AccountForm({ onSignedIn }) {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email")).trim();
    setError("");
    setPending(true);
    try {
      const body = { email, password: fields.get("password") };
      if (signup) body.name = email.split("@")[0];
      const response = await fetch(
        "/api/auth/" + (signup ? "sign-up" : "sign-in") + "/email",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) {
        setError(
          response.status === 429
            ? "Trop de tentatives. Réessayez dans quelques minutes."
            : signup
              ? "Impossible de créer ce compte. Si vous êtes déjà inscrit, connectez-vous."
              : "Connexion impossible. Vérifiez votre adresse e-mail et votre mot de passe.",
        );
      } else {
        await onSignedIn();
      }
    } catch {
      setError("Connexion interrompue. Réessayez.");
    } finally {
      setPending(false);
    }
  }
  return (
    <form className="account-form" onSubmit={submit}>
      <div role="group" aria-label="Compte Be Smart" className="kindtabs">
        <button
          type="button"
          aria-pressed={!signup}
          className={!signup ? "selected" : ""}
          disabled={pending}
          onClick={() => {
            setSignup(false);
            setError("");
          }}
        >
          Connexion
        </button>
        <button
          type="button"
          aria-pressed={signup}
          className={signup ? "selected" : ""}
          disabled={pending}
          onClick={() => {
            setSignup(true);
            setError("");
          }}
        >
          Inscription
        </button>
      </div>
      <label>
        Adresse e-mail
        <input
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
        />
      </label>
      <label>
        Mot de passe
        <input
          key={signup ? "new" : "current"}
          name="password"
          type="password"
          minLength={signup ? 10 : 1}
          maxLength={128}
          autoComplete={signup ? "new-password" : "current-password"}
          required
        />
      </label>
      {signup && <small>Utilisez au moins 10 caractères.</small>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={pending}>
        {pending
          ? "Connexion en cours…"
          : signup
            ? "Créer mon compte"
            : "Me connecter"}
      </button>
    </form>
  );
}
