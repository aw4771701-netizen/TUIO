import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { ErrorBoundary } from "@/components/ErrorBoundary";

// Errors thrown outside React's render cycle (event handlers, async code,
// timers) don't trigger the ErrorBoundary but can still leave the app stuck
// or the screen blank. Log them so they can be diagnosed instead of
// silently disappearing.
window.addEventListener('error', (e) => {
  // eslint-disable-next-line no-console
  console.error('Uncaught error:', e.error || e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  // eslint-disable-next-line no-console
  console.error('Unhandled promise rejection:', e.reason);
});

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
