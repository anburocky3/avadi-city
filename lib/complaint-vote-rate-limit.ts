const VOTE_WINDOW_MS = 60_000;
const MAX_VOTES_PER_WINDOW = 30;
const voteTimestampsByUser = new Map<string, number[]>();

export function checkComplaintVoteRateLimit(userId: string): boolean {
  const now = Date.now();
  const recent = (voteTimestampsByUser.get(userId) ?? []).filter(
    (ts) => now - ts < VOTE_WINDOW_MS,
  );
  if (recent.length >= MAX_VOTES_PER_WINDOW) {
    voteTimestampsByUser.set(userId, recent);
    return true;
  }
  recent.push(now);
  voteTimestampsByUser.set(userId, recent);
  return false;
}

export function resetComplaintVoteRateLimit(userId?: string): void {
  if (userId) {
    voteTimestampsByUser.delete(userId);
    return;
  }
  voteTimestampsByUser.clear();
}
