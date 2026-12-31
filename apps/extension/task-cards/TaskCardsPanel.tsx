import type { TaskCard } from '@tab-organiser/suggestions';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorMessage } from '../messages/error-message';
import { formatWhen } from '../messages/format-when';
import type { ShowError } from '../messages/show-error';
import { deleteTaskCard, editTaskCard } from './chrome-task-cards';
import type { CardEdit } from './edit-card';
import type { TaskTabLists } from './list-task-tabs';
import { TaskTabList } from './TaskTabList';
import './task-cards.css';

/** Every task card with its tabs, to see, edit and delete. */
export function TaskCardsPanel({
  cards,
  tabLists,
  now,
  showError,
  showNotice,
}: {
  cards: TaskCard[] | undefined;
  /** Undefined until everything open and saved is read. */
  tabLists: TaskTabLists | undefined;
  now: number;
  showError: ShowError;
  showNotice(message: string): void;
}) {
  const [editingId, setEditingId] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);

  function run(change: Promise<void>, done: string, failed: string) {
    setIsBusy(true);
    showError();
    // A sort can take a minute, and the change waits for it.
    showNotice('Saving. If tabs are being sorted, this waits until that is done.');
    change
      .then(() => {
        setEditingId(undefined);
        showNotice(done);
      })
      .catch((e: unknown) => {
        showNotice('');
        showError(`${failed}: ${errorMessage(e)}`);
      })
      .finally(() => setIsBusy(false));
  }

  if (!cards) return null;
  return (
    <section aria-labelledby="task-cards-heading">
      <h2 id="task-cards-heading">Tasks ({cards.length})</h2>
      <p>
        One card for each task you have worked on. The sorting model (Clef Flash) reads them to
        decide where a new tab belongs, so a clear card means better sorting.
      </p>
      {cards.length === 0 && <p>No tasks yet. Cards appear once your tabs have been sorted.</p>}
      <ul className="task-cards">
        {cards.map((card) => (
          <li key={card.id}>
            <h3>{card.name}</h3>
            {editingId === card.id ? (
              <CardForm
                card={card}
                isBusy={isBusy}
                onCancel={() => setEditingId(undefined)}
                onSave={(edit) =>
                  run(editTaskCard(card.id, edit), `Saved ${edit.name}.`, 'Could not save the card')
                }
              />
            ) : (
              <>
                <CardDetails card={card} now={now} />
                {tabLists && <TaskTabList tabs={tabLists.byCard.get(card.id) ?? []} />}
                <div className="task-card-actions">
                  <button
                    aria-label={`Edit ${card.name}`}
                    disabled={isBusy}
                    onClick={() => setEditingId(card.id)}
                  >
                    Edit
                  </button>
                  <button
                    aria-label={`Delete ${card.name}`}
                    disabled={isBusy}
                    onClick={() =>
                      run(
                        deleteTaskCard(card.id),
                        `Deleted the card for ${card.name}. No tabs or sessions were closed or deleted. If its tabs are open, they are sorted again.`,
                        'Could not delete the card',
                      )
                    }
                  >
                    Delete
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      {tabLists && tabLists.withoutTask.length > 0 && (
        <>
          <h3>Not in a task</h3>
          <TaskTabList tabs={tabLists.withoutTask} />
        </>
      )}
    </section>
  );
}

function CardDetails({ card, now }: { card: TaskCard; now: number }) {
  return (
    <dl>
      <dt>Covers</dt>
      <dd>{card.covers || 'Not written yet'}</dd>
      {card.notThis && (
        <>
          <dt>Not this</dt>
          <dd>{card.notThis}</dd>
        </>
      )}
      <dt>Examples</dt>
      <dd>{card.examples.join(' · ') || 'None'}</dd>
      <dt>Sites</dt>
      <dd>{card.sites.join(', ')}</dd>
      <dt>Last used</dt>
      <dd>{formatWhen(card.lastUsedAt, now)}</dd>
    </dl>
  );
}

function CardForm({
  card,
  isBusy,
  onSave,
  onCancel,
}: {
  card: TaskCard;
  isBusy: boolean;
  onSave(edit: CardEdit): void;
  onCancel(): void;
}) {
  const nameField = useRef<HTMLInputElement>(null);
  const [edit, setEdit] = useState<CardEdit>({
    name: card.name,
    covers: card.covers,
    notThis: card.notThis,
  });

  // The Edit button is gone, so keyboard focus needs a place to go.
  useEffect(() => nameField.current?.focus(), []);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(edit);
  }

  return (
    <form className="task-card-form" onSubmit={submit}>
      <label>
        Name
        <input
          ref={nameField}
          required
          maxLength={60}
          value={edit.name}
          onChange={({ target }) => setEdit({ ...edit, name: target.value })}
        />
      </label>
      <label>
        What it covers
        <input
          maxLength={200}
          value={edit.covers}
          onChange={({ target }) => setEdit({ ...edit, covers: target.value })}
        />
      </label>
      <label>
        Not this
        <input
          maxLength={200}
          placeholder="Such as: restaurant bookings"
          value={edit.notThis}
          onChange={({ target }) => setEdit({ ...edit, notThis: target.value })}
        />
      </label>
      <p>A new name also renames its open tab group, saved session and parked tabs.</p>
      <div className="task-card-actions">
        <button type="submit" disabled={isBusy}>
          Save
        </button>
        <button type="button" disabled={isBusy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
