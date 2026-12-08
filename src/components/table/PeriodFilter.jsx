import { useId } from 'react'
import { PERIODS } from '../../constants/visit'
import { todayISO } from '../../utils/format'
import { fieldClass } from '../ui'
import Select from '../ui/Select'

// Period select; "Date range…" adds From / To date boxes (each a cell in the TableToolbar grid).
// State: table.state.period / from / to (in the URL).
export default function PeriodFilter({ table }) {
  const { period, from, to } = table.state
  const id = useId()
  const dateBox = (key, label, props) => (
    <div>
      <label htmlFor={id + key}>{label}</label>
      <input id={id + key} type="date" value={table.state[key]} onChange={(e) => table.set({ [key]: e.target.value })} className={fieldClass} {...props} />
    </div>
  )
  return (
    <>
      <Select label="Period" value={period} onChange={(e) => table.set({ period: e.target.value, from: '', to: '' })} options={PERIODS} />
      {period === 'custom' && (
        <>
          {dateBox('from', 'From', { max: to || todayISO() })}
          {dateBox('to', 'To', { min: from || undefined, max: todayISO() })}
        </>
      )}
    </>
  )
}
