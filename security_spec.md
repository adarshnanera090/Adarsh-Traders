# Adarsh Traders Security Specification

## 1. Data Invariants
1. **Identity Isolation**: Every private user document (`users`, `inquiries`, `visits`, `quotations`, `orders`, `notifications`, `priceAlerts`) is bound to its owning UID (`ownerId`, `customerId`, `recipientId`, or path `{userId}`). Non-admin/non-staff users may never read, list, create, update, or delete another user's private records.
2. **No Self-Assigned Privileges**: A user registering their profile in `/users/{userId}` may only select `'farmer'`, `'mill_owner'`, or `'buyer'`. Roles `'admin'` and `'staff'` cannot be written by non-admins on create or update.
3. **Strict Admin Bootstrapping**: Admin rights require verified email match (`adarshdn94@gmail.com` with `email_verified == true`) OR existence of `/admins/{uid}`.
4. **Validated Schemas & Bounds**: Every write validates required/allowed keys (`hasAll`, `hasOnly`, `affectedKeys().hasOnly(...)`), types, string lengths, array sizes, numeric non-negativity, and ID regex (`^[a-zA-Z0-9_-]+$`).
5. **Temporal Integrity**: `createdAt` and `updatedAt` are enforced equal to `request.time`; `createdAt` and owner IDs are immutable after creation.
6. **Terminal State Locking**: Once an inquiry/visit/order/quotation reaches a terminal status (`completed`, `cancelled`, `rejected`), non-admin users cannot modify it.

## 2. Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Profile Escalation**: Create `/users/u1` with `{ role: "admin" }` as non-admin user `u1`.
2. **Role Tampering Update**: Update `/users/u1` changing `role` from `"farmer"` to `"staff"`.
3. **Cross-Tenant Inquiry Read**: User `u2` calls `get` on `/inquiries/inq1` where `ownerId == "u1"`.
4. **Blanket Inquiry List**: User `u2` calls `list` on `/inquiries` without `where('ownerId', '==', 'u2')`.
5. **Spoofed Inquiry Owner**: User `u1` creates `/inquiries/inq2` with `ownerId: "u2"`.
6. **Shadow Field Injection**: User `u1` creates `/inquiries/inq3` adding ghost field `isApproved: true`.
7. **Status Skipping on Create**: User `u1` creates `/inquiries/inq4` with `status: "completed"`.
8. **Spoofed Admin Email (Unverified)**: Caller with `email: "adarshdn94@gmail.com"` and `email_verified: false` attempts to write `/marketRates/r1`.
9. **ID Poisoning**: Caller attempts `create` on `/visits/${'a'.repeat(300)}` exceeding 128-char ID limit.
10. **Client Timestamp Forgery**: User `u1` creates `/priceAlerts/pa1` with `createdAt` set to a past client date instead of `request.time`.
11. **Unbounded Array Injection**: User `u1` submits an inquiry with `items` containing 50 items (> 10 max).
12. **Quotation Amount Tampering**: Customer `u1` updates `/quotations/q1` altering `ratePerQuintal` or `totalAmount` while accepting.
