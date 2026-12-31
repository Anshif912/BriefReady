import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileSearch,
  FlaskConical,
  GitBranch,
  MessageSquareText,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ProductPreview } from '../features/landing/ProductPreview'
import { useWorkspace } from '../hooks/useWorkspace'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const CAPABILITIES = [
  {
    number: '01',
    icon: FileSearch,
    title: 'Evidence-linked extraction',
    description:
      'Every Confirmed and Unclear item quotes the exact phrase and character offsets in the unchanged client text. Missing essentials never invent quotes.',
  },
  {
    number: '02',
    icon: GitBranch,
    title: 'BriefReady Resolve intelligence',
    description:
      'Deterministic dependency mapping, blocker detection, RRPA prioritisation (P = 0.4C + 0.35D + 0.25R), and weighted readiness scoring.',
  },
  {
    number: '03',
    icon: MessageSquareText,
    title: 'Adaptive clarification queue',
    description:
      'Prioritised client questions explain why each decision matters and which downstream deliverables are waiting on the answer.',
  },
  {
    number: '04',
    icon: ClipboardList,
    title: 'Honest, editable project briefs',
    description:
      'Confirmed requirements flow into the brief while unresolved fields stay marked "To be confirmed" until verified with the client.',
  },
]

const STAGES = [
  { step: '1', label: 'Client request submission' },
  { step: '2', label: 'Requirement extraction' },
  { step: '3', label: 'Evidence verification & ambiguity detection' },
  { step: '4', label: 'BriefReady Resolve engine' },
  { step: '5', label: 'Adaptive clarification' },
  { step: '6', label: 'Editable project brief & export' },
]

export function LandingPage() {
  useDocumentTitle('From vague requests to clear project briefs')
  const navigate = useNavigate()
  const { openSampleWorkspace, isAnalyzing } = useWorkspace()

  const handleExploreSample = async () => {
    await openSampleWorkspace()
    navigate('/review')
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
      {/* Asymmetric hero split */}
      <section className="animate-subtle-rise grid items-center gap-10 py-12 md:py-16 lg:grid-cols-12 lg:gap-12 lg:py-20">
        <div className="min-w-0 lg:col-span-5">
          <h1 className="editorial-title text-[clamp(2rem,4.4vw,3.5rem)] font-medium leading-[1.06] tracking-[-0.02em] text-ink">
            From vague requests to clear project briefs
          </h1>
          <p className="mt-5 max-w-[34rem] text-[16px] leading-[1.65] text-ink-secondary">
            BriefReady helps freelancers, small engineering teams, and project managers review
            incomplete client requests before committing to scope, deadlines, or deliverables.
            The original text stays intact while every requirement is classified as Confirmed,
            Unclear, or Missing.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/request')}
              className="inline-flex h-11 items-center gap-2 rounded-[8px] bg-olive px-5 text-[14px] font-medium text-surface transition-[background-color,transform] duration-150 hover:bg-olive-hover active:scale-[0.98]"
            >
              <span>Review a project request</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleExploreSample}
              disabled={isAnalyzing}
              className="inline-flex h-11 items-center gap-2 rounded-[8px] border border-border-strong bg-surface px-5 text-[14px] font-medium text-ink transition-[background-color,border-color,transform] duration-150 hover:bg-sage-soft active:scale-[0.98] disabled:opacity-60"
            >
              <FlaskConical
                className="h-4 w-4 text-ink-secondary"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{isAnalyzing ? 'Opening sample...' : 'Explore a sample project'}</span>
            </button>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-5 text-[13px] text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-olive" strokeWidth={1.75} aria-hidden="true" />
              No account required
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-olive" strokeWidth={1.75} aria-hidden="true" />
              Original request unchanged
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-olive" strokeWidth={1.75} aria-hidden="true" />
              AI extraction + rule fallback
            </span>
          </div>
        </div>

        <div className="min-w-0 lg:col-span-7">
          <ProductPreview />
        </div>
      </section>

      {/* Capabilities band */}
      <section className="border-t border-border py-14 lg:py-16" aria-labelledby="capabilities-heading">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2
              id="capabilities-heading"
              className="editorial-title text-[28px] font-medium leading-[1.18] tracking-[-0.015em] text-ink"
            >
              Designed for verification, not guesswork
            </h2>
            <p className="mt-3 max-w-sm text-[14px] leading-relaxed text-ink-secondary">
              Instead of asking a chatbot to rewrite a messy email, BriefReady separates what the
              client actually said from what remains uncertain or absent.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
            {CAPABILITIES.map(({ number, icon: Icon, title, description }) => (
              <article
                key={number}
                className="flex flex-col rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-sheet)]"
              >
                <div className="flex items-center justify-between">
                  <Icon className="h-4.5 w-4.5 text-olive" strokeWidth={1.75} aria-hidden="true" />
                  <span className="tabular-nums text-[12px] text-ink-muted">{number}</span>
                </div>
                <h3 className="mt-4 text-[15px] font-semibold text-ink">{title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-secondary">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Six-stage overview band */}
      <section className="border-t border-border py-14 lg:py-16" aria-labelledby="workflow-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="workflow-heading"
              className="editorial-title text-[26px] font-medium leading-[1.2] tracking-[-0.015em] text-ink"
            >
              A disciplined six-stage workflow
            </h2>
            <p className="mt-2 text-[14px] text-ink-secondary">
              Move steadily from raw intake text to an agreed, print-ready project brief.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExploreSample}
            disabled={isAnalyzing}
            className="inline-flex h-9 items-center gap-1.5 self-start rounded-[8px] border border-border-strong bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors duration-150 hover:bg-sage-soft sm:self-auto"
          >
            <span>Walk through the bakery sample</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STAGES.map((stage) => (
            <li
              key={stage.step}
              className="flex items-start gap-3 rounded-[10px] border border-border bg-surface px-4 py-3.5"
            >
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-sage-soft tabular-nums text-[12px] font-semibold text-olive">
                {stage.step}
              </span>
              <span className="text-[14px] font-medium leading-snug text-ink">{stage.label}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
