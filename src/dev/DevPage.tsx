import { useId } from 'react';
import { configuredAdapter, useDataQuery, type DataStore } from '../data';
import { tabPath } from '../grownups/helpers';
import { PAPER_NAMES } from '../journeys/paperThemes';
import { getPretendToday, setPretendToday, useToday } from '../lib/clock';
import { href } from '../router';
import { fmt, strings } from '../strings';
import { Icon } from '../ui/Icon';
import { Row, Rows } from '../ui/Rows';
import { FinalePanel } from './FinalePanel';
import { JourneyMotionPanel } from './JourneyMotionPanel';
import { SelfTestPanel } from './SelfTestPanel';
import { turnOffTestSwitches, useTestSwitches } from './testSwitches';
import '../grownups/grownups.css';
import './DevPage.css';

/**
 * #/dev — developer tools, reached from Grown-ups > Settings (behind the
 * same gate): a pretend date, the previews and the storage self-test.
 */

const t = strings.dev;

const householdQuery = (s: DataStore) => s.getCurrentHousehold();

export default function DevPage() {
  const { store, error } = useDataQuery(householdQuery, ['households']);
  const switches = useTestSwitches();

  return (
    <main className="page page--wide dev grownups-page">
      <header className="stack">
        <a href={href(tabPath('settings'))} className="btn btn--small back-link">
          <Icon name="back" /> {t.back}
        </a>
        <h1>{t.title}</h1>
        <p className="muted">{t.intro}</p>
        <p className="muted small">{fmt(t.adapter, { name: store?.adapterName ?? configuredAdapter })}</p>
      </header>

      {error && (
        <p className="alert alert--danger" role="alert">
          {fmt(t.storageError, { message: error.message })}
        </p>
      )}

      {switches > 0 && (
        <div className="alert row" role="status">
          <span>
            <strong>{switches === 1 ? t.switchesOne : fmt(t.switchesOn, { count: switches })}</strong> {t.switchesNote}
          </span>
          <button type="button" className="btn btn--small" onClick={turnOffTestSwitches}>
            {t.switchesOff}
          </button>
        </div>
      )}

      <PretendTodayPanel />
      <JourneyMotionPanel />
      <Rows heading={t.previewHeading}>
        <Row icon="stack" label={t.stackOpen} detail={t.stackIntro} href={href('/dev/stack')} />
        <Row icon="books" label={t.spineOpen} detail={t.spineIntro} href={href('/dev/shelf')} />
        {Object.entries(PAPER_NAMES).map(([name, theme]) => (
          <Row key={name} icon="journey" label={fmt(t.paperOpen, { title: strings.journeys[theme].title })} href={href(`/dev/${name}`)} />
        ))}
      </Rows>
      <FinalePanel />
      <SelfTestPanel />
    </main>
  );
}

/** Pretend it is another day (this tab only), to check due chips and the hub badge. */
function PretendTodayPanel() {
  const id = useId();
  const today = useToday();
  const pretending = getPretendToday();
  return (
    <section className="stack card">
      <h2>{t.pretendHeading}</h2>
      <div className="row pretend-today">
        <label htmlFor={id} className="small">
          {t.pretendToday}
        </label>
        <input
          id={id}
          className="input input--short"
          type="date"
          value={pretending ?? ''}
          onChange={(e) => setPretendToday(e.target.value || null)}
        />
        {pretending && (
          <button type="button" className="btn btn--small" onClick={() => setPretendToday(null)}>
            {fmt(t.pretendReset, { today: new Date().toLocaleDateString() })}
          </button>
        )}
      </div>
      {pretending && <p className="small muted">{today}</p>}
    </section>
  );
}
