import { Field } from '../match/Field'
import { formatNumber, parseDate, parseMeters, parseText, parseVideo } from '../match/matchFields'
import { formatYouTubeLink } from '../player/youtubeLink'
import type { RivalMatch } from './rival'

type RivalMatchFormProps = {
  match: RivalMatch
  suggestions: string[]
  onChange: (changes: Partial<Omit<RivalMatch, 'id'>>) => void
}

export function RivalMatchForm({ match, suggestions, onChange }: RivalMatchFormProps) {
  const { pitch } = match
  return (
    <form
      className="card match-form"
      aria-label="Dane meczu"
      onSubmit={(event) => event.preventDefault()}
    >
      <Field
        label="Link do nagrania na YouTube"
        placeholder="https://www.youtube.com/watch?v=…"
        initialText={match.video ? formatYouTubeLink(match.video) : ''}
        parse={parseVideo}
        onValue={(video) => onChange({ video })}
      />
      <div className="fields">
        <Field
          label="Data"
          required
          type="date"
          max="9999-12-31"
          initialText={match.date}
          parse={parseDate}
          onValue={(date) => onChange({ date })}
        />
        <Field
          label="Przeciwnik"
          suggestions={suggestions}
          initialText={match.opponent}
          parse={parseText}
          onValue={(opponent) => onChange({ opponent })}
        />
      </div>
      <div className="fields">
        <Field
          label="Długość boiska (m)"
          required
          inputMode="decimal"
          initialText={formatNumber(pitch.lengthMeters)}
          parse={parseMeters}
          onValue={(lengthMeters) => onChange({ pitch: { ...pitch, lengthMeters } })}
        />
        <Field
          label="Szerokość boiska (m)"
          required
          inputMode="decimal"
          initialText={formatNumber(pitch.widthMeters)}
          parse={parseMeters}
          onValue={(widthMeters) => onChange({ pitch: { ...pitch, widthMeters } })}
        />
      </div>
    </form>
  )
}
