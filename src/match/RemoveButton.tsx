import { useState } from 'react'

type RemoveButtonProps = {
  label: string
  /** Says what exactly is removed, when the label alone is not enough. */
  description?: string
  question: string
  confirmLabel: string
  disabled: boolean
  onRemove: () => void
}

/** Removes something only after the second click. */
export function RemoveButton({
  label,
  description,
  question,
  confirmLabel,
  disabled,
  onRemove,
}: RemoveButtonProps) {
  const [isAsking, setIsAsking] = useState(false)

  if (isAsking && !disabled) {
    return (
      <span className="confirm" role="group" aria-label="Potwierdzenie usunięcia">
        {question}
        <button type="button" className="danger" onClick={onRemove}>
          {confirmLabel}
        </button>
        <button type="button" autoFocus onClick={() => setIsAsking(false)}>
          Anuluj
        </button>
      </span>
    )
  }
  return (
    <button
      type="button"
      className="danger"
      disabled={disabled}
      aria-label={description}
      onClick={() => setIsAsking(true)}
    >
      {label}
    </button>
  )
}
