/** Warns that tab data will leave this computer. The user must tick the box to carry on. */
export function SharingWarning({
  recipient,
  accepted,
  onChange,
}: {
  recipient: string;
  accepted: boolean;
  onChange(accepted: boolean): void;
}) {
  return (
    <div className="sharing-warning">
      <p role="alert">
        <strong>Your tab titles and URLs will leave this computer.</strong> They will be sent to{' '}
        {recipient} each time you ask for AI suggestions.
      </p>
      <label>
        <input
          type="checkbox"
          checked={accepted}
          onChange={(event) => onChange(event.target.checked)}
        />{' '}
        I understand and want to use it
      </label>
    </div>
  );
}
