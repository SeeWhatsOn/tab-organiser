import { useState } from 'react';
import { errorMessage } from '../messages/error-message';
import { copyExport, exporters, type Exporter } from './exporters';
import type { ReadLaterItem } from './read-later-list';
import type { ShowError } from '../messages/show-error';

/** Copies or downloads the saved list in each available format. */
export function ExportMenu({
  items,
  showError,
}: {
  items: readonly ReadLaterItem[];
  showError: ShowError;
}) {
  const [status, setStatus] = useState('');

  function copy(exporter: Exporter) {
    showError();
    setStatus('');
    copyExport(exporter, items, navigator.clipboard)
      .then(() => setStatus(`Copied as ${exporter.label}.`))
      .catch((e: unknown) => showError(`Could not copy the list: ${errorMessage(e)}`));
  }

  function download(exporter: Exporter) {
    showError();
    setStatus('');
    try {
      downloadExport(exporter, items);
    } catch (e: unknown) {
      showError(`Could not download the list: ${errorMessage(e)}`);
    }
  }

  return (
    <details>
      <summary>Export</summary>
      <div className="read-later-actions">
        {exporters.map((exporter) => (
          <button key={`copy-${exporter.id}`} onClick={() => copy(exporter)}>
            Copy as {exporter.label}
          </button>
        ))}
        {exporters.map((exporter) => (
          <button key={`download-${exporter.id}`} onClick={() => download(exporter)}>
            Download {exporter.label}
          </button>
        ))}
      </div>
      <p role="status">{status}</p>
    </details>
  );
}

// A link click saves the file without needing Chrome's `downloads` permission.
function downloadExport(exporter: Exporter, items: readonly ReadLaterItem[]) {
  const file = new Blob([exporter.toText(items)], { type: exporter.mimeType });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = `read-later.${exporter.fileExtension}`;
  link.click();
  // Give Chrome time to read the file before freeing it.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
