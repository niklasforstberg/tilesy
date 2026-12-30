export default function Message({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <div className="gate">
      <p>{text}</p>
      {action && <button onClick={onAction}>{action}</button>}
    </div>
  )
}
