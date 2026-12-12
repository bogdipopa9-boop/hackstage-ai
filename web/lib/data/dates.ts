/** Today as YYYY-MM-DD (UTC). */
export function todayISO(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** A festival is "not ended" while today <= ends_on (the end date itself still counts). */
export function isNotEnded(endsOn: string, today: string = todayISO()): boolean {
  return endsOn >= today;
}
