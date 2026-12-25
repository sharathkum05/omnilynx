export function PanelHeader({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <header className="panel-header">
      <span className="panel-title">{title}</span>
      <button type="button" className="quiet" onClick={onClose}>
        Close
      </button>
    </header>
  );
}
