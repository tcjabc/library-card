import { formatCalendarDate, formatStampDate } from '../lib/dates';
import { fmt, strings } from '../strings';
import { dueStatus } from './due';

/** A due date as the library's stamp on a date slip: "29 Dec", a little crooked; boxed in red once it's overdue. */
export function DueStamp({ due, today }: { due: string | null; today: string }) {
  const t = strings.library;
  const status = dueStatus(due, today);
  if (status === 'none' || !due) return <span className="small muted">{t.noDueDate}</span>;
  return (
    <span className={`due-stamp due-stamp--${status}`}>
      <span aria-hidden="true">{formatStampDate(due)}</span>
      <span className="visually-hidden">
        {status === 'overdue' ? `${t.overdue}, ` : ''}
        {fmt(t.dueOn, { date: formatCalendarDate(due) })}
      </span>
    </span>
  );
}
