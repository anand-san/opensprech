export interface Plans {
  made: number;
  talked: number;
  again: number;
  further: number;
  easy: number;
  fits: number;
  hard: number;
  others: number;
  othersAgain: number;
}
export function plansSql(since: string): string;
export function plansLines(row: Plans): [name: string, value: string][];
