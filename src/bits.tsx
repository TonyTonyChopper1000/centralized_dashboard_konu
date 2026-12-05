/* A missing value: one dash everywhere, with a tooltip */
export function Nil() {
  return (
    <span className="nil" title="Not recorded">
      —<span className="sr-only">Not recorded</span>
    </span>
  )
}
