import { useId, useState, type ComponentProps } from 'react'
import type { Parsed } from './matchFields'

type InputProps = Pick<
  ComponentProps<'input'>,
  'type' | 'inputMode' | 'placeholder' | 'max' | 'className' | 'autoFocus'
> & {
  /** Shown by the browser while typing; any other text can still be typed. */
  suggestions?: string[]
  /** Adds an asterisk. The browser does not check it, because it would show its own messages. */
  required?: boolean
}

type FieldProps<Value> = InputProps & {
  label: string
  /** The saved value as text, read only once, when the field appears. */
  initialText: string
  parse: (text: string) => Parsed<Value>
  /** Called only with correct values. */
  onValue: (value: Value) => void
}

/** Keeps the typed text separately from the match, so an incorrect text stays visible but unsaved. */
export function Field<Value>({ label, initialText, parse, onValue, ...input }: FieldProps<Value>) {
  const [text, setText] = useState(initialText)
  const [error, setError] = useState<string | null>(null)

  const handleChange = (nextText: string) => {
    setText(nextText)
    const parsed = parse(nextText)
    if ('error' in parsed) {
      setError(parsed.error)
    } else {
      setError(null)
      onValue(parsed.value)
    }
  }

  return <TextField {...input} label={label} text={text} error={error} onText={handleChange} />
}

type TextFieldProps = InputProps & {
  label: string
  text: string
  error: string | null
  /** Marks the field in red without a message, when the form itself says what is missing. */
  missing?: boolean
  onText: (text: string) => void
}

/** Only shows the text and the error; the parent component keeps them. */
export function TextField({
  label,
  text,
  error,
  onText,
  suggestions = [],
  required = false,
  missing = false,
  ...input
}: TextFieldProps) {
  const id = useId()

  return (
    <div className="field">
      <label htmlFor={id} className={required ? 'required' : undefined}>
        {label}
      </label>
      <input
        {...input}
        id={id}
        value={text}
        onChange={(event) => onText(event.target.value)}
        autoComplete="off"
        list={suggestions.length > 0 ? `${id}-suggestions` : undefined}
        aria-required={required}
        aria-invalid={missing || error !== null}
        aria-describedby={error === null ? undefined : `${id}-error`}
      />
      {suggestions.length > 0 && (
        <datalist id={`${id}-suggestions`}>
          {suggestions.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      )}
      {error !== null && (
        <p className="error" role="alert" id={`${id}-error`}>
          {error} Tej zmiany nie zapisano.
        </p>
      )}
    </div>
  )
}
