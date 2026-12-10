import React from "react";
import { createRoot } from "react-dom/client";
const root = createRoot(document.getElementById("office"));
let token = 0;
class Boundary extends React.Component {
  state = { fault: false };
  static getDerivedStateFromError() {
    return { fault: true };
  }
  componentDidCatch() {
    this.props.onError("Ce document ne peut pas être affiché dans l’éditeur.");
  }
  render() {
    return this.state.fault ? (
      <p className="boot">Impossible d’afficher ce document.</p>
    ) : (
      this.props.children
    );
  }
}
window.beSmartOffice = {
  async open(file, host) {
    const key = ++token;
    const adapter =
      file.kind === "report"
        ? await import("./word.jsx")
        : await import("./slides.jsx");
    if (key !== token) return;
    const Editor = adapter.default;
    root.render(
      <Boundary key={key} onError={host.error}>
        <Editor
          bytes={new Uint8Array(file.bytes)}
          title={file.name}
          host={host}
        />
      </Boundary>,
    );
  },
};
