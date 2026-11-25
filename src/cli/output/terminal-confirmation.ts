import { createInterface } from 'node:readline'

type PromptStreams = {
  input: NodeJS.ReadableStream & { isTTY?: boolean }
  output: NodeJS.WritableStream & { isTTY?: boolean }
}

type TerminalConfirmation = (question: string) => Promise<boolean>

export function terminalConfirmationFor(
  json: boolean,
  streams: PromptStreams = { input: process.stdin, output: process.stdout }
): TerminalConfirmation | undefined {
  if (json || !streams.input.isTTY || !streams.output.isTTY) {
    return undefined
  }
  return (question) =>
    new Promise((resolve) => {
      const rl = createInterface({ input: streams.input, output: streams.output })
      let answered = false
      const finish = (yes: boolean): void => {
        if (answered) {
          return
        }
        answered = true
        rl.close()
        resolve(yes)
      }
      // Without SIGINT handling readline pauses and leaves the question hanging.
      rl.on('SIGINT', () => {
        streams.output.write('\n')
        finish(false)
      })
      rl.on('close', () => {
        if (!answered) {
          streams.output.write('\n')
        }
        finish(false)
      })
      rl.question(question, (answer) => finish(/^y(es)?$/i.test(answer.trim())))
    })
}
