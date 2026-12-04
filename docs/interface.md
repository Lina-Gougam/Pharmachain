# PharmaChain Shared Interface

This document must record every agreed shared contract and frontend interface.

Keep it synchronized with `PharmaChain_Project_Spec.md` and the implementation.

Document at least:

- Smart-contract function names and parameters
- Returned data structures
- Contract events
- Role permissions
- `cancelTransfer(batchId)` is available to the original sender, chosen receiver, or administrator while a proposal is pending.
- `recallBatch` emits `TransferCancelledByRecall(batchId, from, to, recalledBy)` when it removes a pending transfer, then emits `BatchRecalled`; consumers should clear pending state on either cancellation event.
- Expired batches cannot be transferred, using the same UTC expiry boundary as public verification.
- The manufacturer cannot register more serials after the batch has been transferred.
- Actor roles can only be changed through `authorizeActor` and `revokeActor`; inherited `grantRole`, `revokeRole`, and `renounceRole` calls are disabled.
- Administrators cannot be assigned manufacturer, distributor, or pharmacy roles.
- `registerBatch` accepts manufacturing and expiry timestamps only at UTC midnight.
- Revoking an owner's role does not change batch ownership. The owner cannot initiate a transfer until re-authorized with the required role; a pending transfer stays blocked until both parties regain their recorded roles, and remains cancellable by its sender, receiver, or admin.
- Frontend helper exports
- Shared file locations
- Revocation behavior defined by R4
