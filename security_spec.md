# Security Specification — Saanj Atelier Firestore Rules

## 1. Data Invariants
1. **PII Isolation**: User profiles (`/users/{userId}`) and orders (`/orders/{orderId}`) contain phone numbers, emails, and home delivery addresses. Only the owning verified user (`request.auth.uid == userId` / `resource.data.customerId`) or a verified Tailor Admin (`isAdmin()`) may read or list them.
2. **Master Gate Relational Integrity**:
   - A measurement profile (`/users/{userId}/measurements/{profileId}`) cannot be created unless parent `/users/{userId}` exists and `incoming().userId == userId == request.auth.uid`.
   - An order attachment (`/orders/{orderId}/attachments/{attachmentId}`) cannot be created unless parent `/orders/{orderId}` exists and `get(.../orders/{orderId}).data.customerId == request.auth.uid`.
3. **No Self-Assigned Privileges**: Users cannot write to `/admins/{adminId}` or inject `role` / `isAdmin` fields into `/users/{userId}`.
4. **Action-Based Order Lifecycle & Terminal Locking**:
   - Customers create orders only in status `"Order Submitted"` with `quoteConfirmed == false` and without setting `quotedPrice` or `tailorNotes`.
   - Customers may only confirm a quote (`quoteConfirmed: true`) when `existing().status == "Accepted & Quoted"`, or update delivery address/phone/preferred date prior to `"Cutting & Stitching"`.
   - Only Tailor Admins (`isAdmin()`) can set quotes, decline orders, or advance statuses through the workshop lifecycle.
   - Once an order reaches a terminal status (`"Delivered"` or `"Declined"`), non-admin updates are strictly rejected.
5. **Temporal Integrity & Path Hardening**: All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`. All single-document path IDs must satisfy `^[a-zA-Z0-9_\-]+$` with length `<= 128`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Order Create**: Customer A attempts to create `/orders/ord-spoof` with `customerId: "customerB"`.
2. **Self-Quoting Price Injection**: Customer A creates an order with `status: "Accepted & Quoted"` and `quotedPrice: 1`.
3. **Shadow Field Injection (User Profile)**: Customer A updates `/users/{uid}` adding ghost field `isAdmin: true` or `role: "tailor"`.
4. **Admin Escalation Write**: Customer A attempts to write `/admins/{uid}` with `{ uid: auth.uid }`.
5. **Cross-Customer PII Read**: Customer A attempts `get(/orders/orderOwnedByB)` or `list(/orders)` without matching `customerId == auth.uid`.
6. **Email Spoofing (Unverified Admin Email)**: User signs in with `email: "99persnal99@gmail.com"` but `email_verified: false` and attempts to list all `/orders`.
7. **State Shortcutting by Customer**: Customer A attempts to update their own order `status` directly from `"Order Submitted"` to `"Delivered"`.
8. **Terminal State Tampering**: Customer A attempts to modify `deliveryAddress` on an order whose status is `"Delivered"`.
9. **Resource Poisoning via Oversized ID**: Customer A attempts to create `/orders/{1500-char-id}`.
10. **Value Poisoning on Allowed Key**: Customer A attempts to update `deliveryAddress` with a 5,000-character string or a boolean value.
11. **Orphaned Measurement Write**: Customer A attempts to create `/users/{uid}/measurements/m1` before `/users/{uid}` exists.
12. **Timestamp Spoofing**: Customer A creates an order with a backdated client timestamp `createdAt` instead of `serverTimestamp()`.
