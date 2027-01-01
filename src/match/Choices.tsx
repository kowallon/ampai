type ChoicesProps<Value> = {
  label: string
  options: [value: Value, label: string][]
  chosen: Value | null
  /** Adds an asterisk; without this answer the whole form cannot be saved. */
  required?: boolean
  /** Marks the question in red, after a try to save without an answer. */
  missing?: boolean
  onChoose: (value: Value) => void
}

/** One question with its possible answers as buttons. */
export function Choices<Value extends string | number>({
  label,
  options,
  chosen,
  required = false,
  missing = false,
  onChoose,
}: ChoicesProps<Value>) {
  return (
    <div className={missing ? 'choices-missing' : undefined}>
      <div className={required ? 'required' : undefined}>{label}</div>
      <div className="toggles" role="group" aria-label={label}>
        {options.map(([value, text]) => (
          <button
            key={value}
            type="button"
            aria-pressed={chosen === value}
            onClick={() => onChoose(value)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}
