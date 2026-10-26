import type { AccountSummary } from "./domain.ts";

// Shared balances repeat on every cohort account; count each student wallet once.
export function studentBalanceTotals(accounts: AccountSummary[], studentId: string) {
  const wallets = new Map<string, { amount: number; shared: boolean }>();
  for (const account of accounts) {
    if (account.studentId !== studentId) continue;
    const previous = wallets.get(account.currency);
    if (account.sharedAccountFunds !== undefined) {
      wallets.set(account.currency, { amount: account.sharedAccountFunds, shared: true });
    } else if (!previous?.shared) {
      wallets.set(account.currency, {
        amount: (previous?.amount ?? 0) + account.accountFunds,
        shared: false,
      });
    }
  }
  return [...wallets].map(([currency, wallet]) => ({ currency, amount: wallet.amount }));
}
