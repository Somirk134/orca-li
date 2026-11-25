export function SkillInstallManagementStatus(props: {
  resultLabel: string | null
  error: string | null
  notice: string | null
}): React.JSX.Element {
  return (
    <>
      {props.resultLabel ? (
        <p className="text-xs text-muted-foreground" role="status" aria-live="polite">
          {props.resultLabel}
        </p>
      ) : null}
      {props.error ? (
        <p className="text-xs text-destructive" role="alert">
          {props.error}
        </p>
      ) : null}
      {props.notice ? (
        <p className="text-xs text-muted-foreground" role="status" aria-live="polite">
          {props.notice}
        </p>
      ) : null}
    </>
  )
}
