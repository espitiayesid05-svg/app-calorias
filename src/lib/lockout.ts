export interface LockoutState {
  failures: number;
  lockedUntil: number;
}

export function delayAfterFailures(failures: number): number {
  if (failures < 5) return 0;
  const step = Math.min(failures - 4, 6);
  return Math.min(5 * 60_000, 5_000 * 2 ** (step - 1));
}

export function registerFailure(state: LockoutState, now = Date.now()): LockoutState {
  const failures = state.failures + 1;
  return { failures, lockedUntil: now + delayAfterFailures(failures) };
}

export function lockRemainingMs(state: LockoutState, now = Date.now()): number {
  return Math.max(0, state.lockedUntil - now);
}

export function clearFailures(): LockoutState {
  return { failures: 0, lockedUntil: 0 };
}

/** Keep the session open while the user is picking or recognizing a plate photo. */
export function shouldHoldAutoLock(state: { pickingPhoto: boolean; recognizingPhoto: boolean }): boolean {
  return state.pickingPhoto || state.recognizingPhoto;
}
