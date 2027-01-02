// The way out of a window, said the same way in every one of them: the word, and the key that does it in a cap. Each window had
// it in its own way ("Close (M)", "Close I", "Close").

/** Write a close button: "Close" and, where there is one, its key. Nothing is written when it says so already. */
export function closeWords(button: HTMLElement, key: string): void {
  if (button.textContent === (key ? `Close ${key}` : 'Close')) return;
  button.textContent = key ? 'Close ' : 'Close';
  if (!key) return;
  const cap = document.createElement('b');
  cap.textContent = key;
  button.appendChild(cap);
}
