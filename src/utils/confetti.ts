/**
 * Dynamically lazy-loaded confetti reward engine.
 * Ensures zero bundle weight on initial page load, only loaded on completion reward.
 */
export async function triggerConfetti(options?: any): Promise<void> {
  try {
    const { default: confetti } = await import('canvas-confetti');
    confetti(options);
  } catch {
    // graceful fallback if canvas is unavailable
  }
}
