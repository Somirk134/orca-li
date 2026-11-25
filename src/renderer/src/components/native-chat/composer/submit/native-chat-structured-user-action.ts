// User admission owns reveal; draft consumption belongs only to draft submission.

// User admission owns reveal; draft consumption belongs only to draft submission.
export function completeNativeChatStructuredUserAction(reveal: (() => void) | undefined): void {
  reveal?.()
}
