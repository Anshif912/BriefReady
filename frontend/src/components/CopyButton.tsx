import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { copyTextToClipboard } from '../utils/clipboard'

interface CopyButtonProps {
  text: string
  label: string
  copiedLabel?: string
  variant?: 'secondary' | 'ghost' | 'primary'
  size?: 'sm' | 'md'
  className?: string
}

export function CopyButton({
  text,
  label,
  copiedLabel = 'Copied',
  variant = 'secondary',
  size = 'sm',
  className = '',
}: CopyButtonProps) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (status === 'idle') return
    const timer = window.setTimeout(() => setStatus('idle'), 2000)
    return () => window.clearTimeout(timer)
  }, [status])

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(text)
    setStatus(ok ? 'copied' : 'failed')
  }

  const variantClasses = {
    primary:
      'bg-olive text-surface border border-olive hover:bg-olive-hover active:scale-[0.98]',
    secondary:
      'bg-surface text-ink border border-border-strong hover:bg-sage-soft active:scale-[0.98]',
    ghost:
      'bg-transparent text-ink-secondary border border-transparent hover:bg-sage-soft hover:text-ink active:scale-[0.98]',
  }

  const sizeClasses =
    size === 'sm' ? 'h-8 px-2.5 text-[12px] gap-1.5' : 'h-9 px-3.5 text-[13px] gap-2'

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex shrink-0 items-center justify-center rounded-[8px] font-medium transition-[background-color,border-color,color,transform] duration-150 ${variantClasses[variant]} ${sizeClasses} ${className}`}
      aria-live="polite"
    >
      {status === 'copied' ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-confirmed-ink" strokeWidth={2} aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      )}
      <span>
        {status === 'copied'
          ? copiedLabel
          : status === 'failed'
            ? 'Copy failed'
            : label}
      </span>
    </button>
  )
}
