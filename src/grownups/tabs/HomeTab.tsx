import { useCallback, useState } from 'react';
import { useDataQuery, type DataStore } from '../../data';
import { NoteEditor } from '../../notes/NoteEditor';
import { href } from '../../router';
import { useSignedInGrownUp } from '../../session/useSignedInGrownUp';
import { strings } from '../../strings';
import { Row, Rows } from '../../ui/Rows';
import type { TabProps } from './types';

const t = strings.grownups.homeTab;

/** Grown-ups > Home: what waits for a grown-up, and their own reading. */
export function HomeTab({ store, household }: TabProps) {
  const reader = useSignedInGrownUp();
  const toCheckQuery = useCallback((s: DataStore) => s.listPendingReads(household.id).then((list) => list.length), [household.id]);
  const { data: toCheck = 0 } = useDataQuery(toCheckQuery, ['read_events']);
  const [writing, setWriting] = useState(false);
  return (
    <>
      <Rows heading={t.children}>
        <Row icon="check" label={strings.reads.toCheckHeading} value={toCheck} href={href(reader ? '/check' : '/grownups/family')} />
        <Row icon="note" label={strings.notes.write} onClick={() => setWriting(true)} />
      </Rows>
      {reader && (
        <Rows heading={t.mine}>
          <Row icon="books" label={strings.hub.shelf} href={href('/shelf')} />
          <Row icon="library" label={strings.hub.library} href={href('/library')} />
          <Row icon="stack" label={strings.hub.staircase} href={href('/staircase')} />
        </Rows>
      )}
      {writing && <NoteEditor store={store} householdId={household.id} note={null} authorId={reader?.id ?? null} onClose={() => setWriting(false)} />}
    </>
  );
}
