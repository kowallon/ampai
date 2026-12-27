import { useState, type SubmitEvent } from 'react'
import { VideoPlayer } from './player/VideoPlayer'
import { parseYouTubeLink, type VideoLink } from './player/youtubeLink'

export function App() {
  const [text, setText] = useState('')
  const [isInvalid, setIsInvalid] = useState(false)
  // The number changes on every submit, so the same link can be loaded again after an error.
  const [opened, setOpened] = useState<{ link: VideoLink; attempt: number } | null>(null)

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const link = parseYouTubeLink(text)
    setIsInvalid(link === null)
    if (!link) return

    setOpened((previous) => ({ link, attempt: (previous?.attempt ?? 0) + 1 }))
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }

  return (
    <main>
      <h1>AmpAi</h1>
      <p>Analiza meczów ampfutbolu dla trenerów. Pierwsza wersja jest w budowie.</p>

      <form onSubmit={handleSubmit}>
        <label htmlFor="video-link">Link do nagrania na YouTube</label>
        <div className="link-row">
          <input
            id="video-link"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            autoComplete="off"
          />
          <button>Otwórz</button>
        </div>
        {isInvalid && (
          <p className="error" role="alert">
            To nie jest link do filmu na YouTube. Skopiuj adres filmu i wklej go ponownie.
          </p>
        )}
      </form>

      {opened && <VideoPlayer key={opened.attempt} link={opened.link} />}
    </main>
  )
}
