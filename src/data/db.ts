import Dexie, { type Table } from 'dexie'
import { makeId, type Base, type Store, type Tables, type Snapshot } from '../domain/model.ts'

const schema = {
  settings:'id', tasks:'id,day,seriesId,&[seriesId+originDay],projectId,goalId', series:'id', templates:'id',
  categories:'id', projects:'id,categoryId', goals:'id,categoryId', goalEntries:'id,goalId,day',
  sessions:'id,day,taskId,goalId,projectId', timer:'id', counters:'id', drafts:'id,counterId,taskId',
  counts:'id,day,counterId,taskId,goalId', habits:'id', checkins:'id,habitId,day,&[habitId+day]',
  journals:'id,&day', wellness:'id,&day', loans:'id,direction,day', repayments:'id,loanId,day',
  members:'id,order', months:'id,&month', fees:'id,month,memberId,&[month+memberId]',
  attachments:'id,[ownerType+ownerId]',
}
export const stores = Object.keys(schema) as Store[]
export class ZhixingDb extends Dexie {
  constructor(name = 'zhixing-local') {
    super(name)
    this.version(1).stores(schema)
    this.version(2).stores({...schema, attachments: 'id,[ownerType+ownerId],ownerId'}).upgrade(tx =>
      tx.table('fees').toCollection().modify(row => {
        row.amount ??= null
        row.due ??= null
        row.memberNote ??= ''
      }))
  }
  data<K extends Store>(name: K): Table<Tables[K], string> {
    return this.table<Tables[K], string>(name)
  }
}
export const db = new ZhixingDb()
export const emptySnapshot = Object.fromEntries(stores.map(name => [name, []])) as unknown as Snapshot
export async function snapshot(database = db): Promise<Snapshot> {
  return database.transaction('r', stores, async () => Object.fromEntries(await Promise.all(
    stores.map(async name => [name, await database.data(name).toArray()]),
  )) as Snapshot)
}
export function stamp<T extends object>(values:T, previous?: Base, id?:string): T & Base {
  const now = Date.now()
  return {...values, id:id ?? previous?.id ?? makeId(), createdAt:previous?.createdAt ?? now, updatedAt:now}
}
export async function write<K extends Store>(store:K, values:Omit<Tables[K], keyof Base>, id?:string, database=db) {
  return database.transaction('rw', store, async () => {
    const table = database.data(store)
    const old = id ? await table.get(id) : undefined
    const row = stamp({...old, ...values}, old, id) as Tables[K]
    await table.put(row)
    return row
  })
}
export const remove = (store: Store, id: string) => db.data(store).delete(id)
export function patchSetting(values:Partial<Tables['settings']>) {
  return write('settings', values, 'preferences')
}

