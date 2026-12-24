export interface Five {
  spoke: number;
  reviewed: number;
  dismissed: number;
  misheard: number;
  again: number;
  cost: number;
  active: number;
  paying: number;
  emptied: number;
}
export function fiveSql(since: string, now?: Date): string;
export function fiveLines(row: Five): [name: string, value: string][];
