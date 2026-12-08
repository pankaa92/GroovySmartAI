# FinSmart AI Security Specification & Payload-First TDD

## 1. Data Invariants

1. **Strict UID Isolation**: Every private document under `/users/{userId}` and its subcollections (`accounts`, `categories`, `transactions`, `budgets`, `savingsGoals`, `recurringPayments`, `imports`, `notifications`) is readable and writable ONLY when `request.auth != null`, `request.auth.uid == userId`, and `incoming().uid == request.auth.uid`.
2. **Verified Email Requirement**: All private document writes require `request.auth.token.email_verified == true`.
3. **Parent Master Gate**: Every subcollection document (`accounts`, `categories`, `transactions`, `budgets`, `savingsGoals`, `recurringPayments`, `imports`, `notifications`) requires that the parent `/users/{userId}` document exists (using `exists()`).
4. **Cross-Entity Consistency**:
   - Every transaction must reference an existing `accountId` and `categoryId` belonging to the same `userId` (`exists(...)`).
   - Every transfer transaction with a non-empty `toAccountId` must reference an existing `toAccountId` belonging to the same `userId` and must not equal `accountId`.
5. **Minor-Unit Integer Integrity**: `amountMinor`, `limitMinor`, `targetMinor` must be positive integers (`is int && > 0`). `openingBalanceMinor`, `currentBalanceMinor`, and `savedMinor` must be integers (`is int`).
6. **Temporal Integrity & Immutability**:
   - `createdAt == request.time` on `create`.
   - `updatedAt == request.time` on `create` and `update`.
   - `createdAt`, `uid`, and `id` are strictly immutable on `update`.
7. **Public Category Protection**: `/publicCategories/{categoryId}` is readable by anyone (`allow read: if true`) and writable only by verified admins (`isAdmin()`).
8. **No Shadow Fields**: Every create checks `data.keys().hasAll([...]) && data.keys().hasOnly([...])`. Every update uses `affectedKeys().hasOnly([...])` inside action branches and re-runs `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Cross-User Profile Read**: User B attempts `get(/users/userA)` -> `PERMISSION_DENIED`.
2. **Cross-User Transaction List**: User B attempts `list(/users/userA/transactions)` -> `PERMISSION_DENIED`.
3. **UID Spoofing on Create**: User B creates `/users/userB/transactions/tx1` with `uid: "userA"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User A creates `/users/userA/accounts/acc1` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Negative Transaction Amount**: User A creates a transaction with `amountMinor: -500` or `amountMinor: 12.5` (float) -> `PERMISSION_DENIED`.
6. **Orphaned Transaction Account**: User A creates a transaction referencing a non-existent `accountId: "fake_acc"` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: User A attempts to write `/users/userA/accounts/invalid$id*with*badchars` or a >128 char ID -> `PERMISSION_DENIED`.
8. **CreatedAt Forgery**: User A creates a transaction with a backdated client timestamp `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
9. **Immutable UID Mutation on Update**: User A updates `/users/userA/accounts/acc1` attempting to change `uid` or `createdAt` -> `PERMISSION_DENIED`.
10. **Unverified Email Write**: User with `email_verified: false` attempts to write `/users/userUnverified/accounts/acc1` -> `PERMISSION_DENIED`.
11. **Public Category Tampering**: Ordinary authenticated user attempts to write `/publicCategories/hack` -> `PERMISSION_DENIED`.
12. **Self-Transfer Loop**: User A creates a `transfer` transaction where `accountId == toAccountId` -> `PERMISSION_DENIED`.
