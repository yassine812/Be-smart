const header = "x-be-smart-guest";
const keyName = "be-smart-guest-workspace";
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let tabKey;

// The studio stores its interview in sessionStorage. Keep its guest key for
// the same lifetime, including when the student reloads the tab.
export function guestHeaders() {
  if (!tabKey) {
    try {
      tabKey = sessionStorage.getItem(keyName);
    } catch {}
    if (!uuid.test(tabKey)) {
      tabKey = crypto.randomUUID();
      try {
        sessionStorage.setItem(keyName, tabKey);
      } catch {}
    }
  }
  return { [header]: tabKey };
}

// Guest-owned uploads and approvals never share the account namespace.
export async function guestOwner(request) {
  const key = request.headers.get(header);
  if (!uuid.test(key)) return null;
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(key),
  );
  return (
    "guest:" +
    Array.from(new Uint8Array(bytes), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("")
  );
}
