import { list, number, object, text } from '../match/readers'

const CHAT = 'https://openrouter.ai/api/v1/chat/completions'
const MODEL = 'z-ai/glm-5.3:free'
const TIMEOUT_MS = 60_000

export type ChatProblem =
  /** The key is wrong, removed or expired. */
  | 'key'
  | 'limit'
  | 'unavailable'
  | 'timeout'
  | 'offline'
  | 'failed'

export type ChatAnswer = {
  text: string
  /** The model that really answered, as OpenRouter reports it. */
  model: string
  questionTokens: number
  /** Includes the hidden reasoning of the model, so it can be more than the text needs. */
  answerTokens: number
}

export type ChatResult = { ok: true; answer: ChatAnswer } | { ok: false; problem: ChatProblem }

/** Asks once. It never repeats by itself, because free questions are limited every day. */
export async function askModel(key: string, question: string): Promise<ChatResult> {
  try {
    const response = await fetch(CHAT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: 'user', content: question }],
        // This model always reasons, by default as long as it can.
        reasoning: { effort: 'low' },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) return { ok: false, problem: problemOf(response.status) }
    return readResult(await response.json())
  } catch (error) {
    return { ok: false, problem: problemOfException(error) }
  }
}

const readCompletion = object({
  model: text,
  choices: list(object({ message: object({ content: text }) })),
  usage: object({ prompt_tokens: number, completion_tokens: number }),
})

const readError = object({ error: object({ code: number }) })
const readChoiceError = object({ choices: list(readError) })

/** The answer comes from the network, so every field is checked. */
function readResult(body: unknown): ChatResult {
  // The model can fail after the server has already sent the status 200.
  const errorCode =
    tryRead(readError, body)?.error.code ?? tryRead(readChoiceError, body)?.choices[0]?.error.code
  if (errorCode !== undefined) return { ok: false, problem: problemOf(errorCode) }

  const completion = tryRead(readCompletion, body)
  const answer = completion?.choices[0]?.message.content.trim()
  if (!completion || !answer) return { ok: false, problem: 'failed' }
  return {
    ok: true,
    answer: {
      text: answer,
      model: completion.model,
      questionTokens: completion.usage.prompt_tokens,
      answerTokens: completion.usage.completion_tokens,
    },
  }
}

function tryRead<Value>(read: (value: unknown) => Value, value: unknown): Value | null {
  try {
    return read(value)
  } catch {
    return null
  }
}

function problemOf(status: number): ChatProblem {
  switch (status) {
    case 401:
      return 'key'
    // 402 is the limit of money, 429 the limit of questions.
    case 402:
    case 429:
      return 'limit'
    case 404:
    case 503:
      return 'unavailable'
    case 408:
      return 'timeout'
    default:
      return 'failed'
  }
}

function problemOfException(error: unknown): ChatProblem {
  if (error instanceof DOMException && error.name === 'TimeoutError') return 'timeout'
  // The server has answered, but not with JSON.
  if (error instanceof SyntaxError) return 'failed'
  return 'offline'
}
