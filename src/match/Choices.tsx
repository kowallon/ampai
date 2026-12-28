type ChoicesProps<Value> = {
  label: string
  options: [value: Value, label: string][]
  chosen: Value | null
  onChoose: (value: Value) => void
}

/** One question with its possible answers as buttons. */
export function Choices<Value extends string | number>({
  label,
  options,
  chosen,
  onChoose,
}: ChoicesProps<Value>) {
  return (
    <div>
      <div>{label}</div>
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
