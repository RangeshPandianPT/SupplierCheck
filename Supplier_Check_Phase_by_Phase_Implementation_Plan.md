# Supplier Check
## Startup-Grade, Phase-by-Phase Implementation Plan

**Product positioning:** Verify before you transact. Track until you get paid.  
**Initial market:** Small manufacturers, wholesalers, distributors, and CA firms in Chennai, Tamil Nadu.  
**Initial launch cluster:** Choose one cluster first, such as Ambattur or Guindy.  
**Document purpose:** This is the source-of-truth implementation roadmap for building Supplier Check in Antigravity. Execute one phase at a time, validate its acceptance criteria, and do not skip ahead because a screen looks finished.

---

# 0. Product North Star

Supplier Check is a B2B SaaS platform that helps an MSME:

1. Check available, legitimate business and GST registration information about a buyer or supplier before extending credit or making an advance.
2. Record business relationships and retain a dated history of checks.
3. Track invoices, due dates, outstanding amounts, and overdue receivables.
4. Send controlled, user-approved payment reminders.
5. Build a useful operational view of counterparties, credit exposure, and collections over time.

The product is **not** a fraud detector, credit bureau, legal due-diligence service, or guarantee of payment. GST registration and filing information are signals, not proof of financial reliability.

## Product principles

- Evidence before scores: every risk indicator must show the underlying fact, source, and last-checked date.
- Unknown is a valid result: unavailable or stale data must never be represented as safe.
- No unsupported allegations: do not label a person or business fraudulent.
- Human control: users review and approve outbound reminders.
- Tenant isolation: one customer must never access another customer's records.
- Reliability over visual polish: data correctness, auditability, and security come before advanced animations.
- Narrow first market: build for a clearly defined Chennai MSME workflow before expanding.
- Paid validation: measure actual use and willingness to pay, not compliments.

---

# 1. Target Users and Initial Use Cases

## Primary customer profiles

### A. Small manufacturer
- Buys raw materials from multiple suppliers.
- Sells products to distributors or other businesses, often on credit.
- Needs to review a new counterparty and monitor receivables.
- Likely buyer: owner, finance manager, accounts manager.

### B. Wholesaler or distributor
- Has many repeat buyers and suppliers.
- Needs a simple view of who owes money, what is overdue, and whom to follow up with.
- Likely buyer: owner or accounts staff.

### C. CA firm or outsourced accounts team
- Manages accounting workflows for multiple MSME clients.
- May need separate client workspaces, controlled access, and reporting.
- Treat as a later customer segment unless interviews show strong early demand.

## Initial jobs-to-be-done

1. “Before I give a new customer credit, show me the available business registration facts and anything that needs checking.”
2. “When I add a supplier, keep its verified details and check history in one place.”
3. “Show me which invoices are due, overdue, or partially paid.”
4. “Help me follow up consistently without sending incorrect or embarrassing reminders.”
5. “Show me how much money is outstanding by customer and how long it has been overdue.”

## Explicitly out of scope for the first release

- Automated lending or credit decisions.
- Claims that the app can identify fraud.
- Machine-learning risk prediction.
- Legal case or litigation screening.
- TReDS integrations.
- Payment collection or escrow.
- Full accounting or ERP replacement.
- Native mobile applications.
- Unsupervised WhatsApp messaging.
- Scraping GST portals, bypassing CAPTCHAs, or using unofficial data access.

---

# 2. Product Success Metrics

Measure these from the first pilot. Do not use vanity metrics such as page views as the main success measure.

## Discovery and validation
- 10 or more structured interviews with MSME owners, accounts staff, or CAs.
- At least 5 interviewees agree to test a working prototype.
- At least 3 businesses commit to a paid pilot or provide a concrete purchase commitment.
- Record the current method, time spent, frequency of the problem, and financial impact.

## MVP usage
- At least 10 pilot businesses onboarded.
- At least 100 legitimate GSTIN checks completed, subject to provider terms and permitted use.
- At least 50 invoices entered or imported.
- At least 5 businesses return and use the product weekly.
- No cross-tenant data exposure.
- No reminder sent without an authorised user action or configured approval.

## Outcome metrics
- Number and value of overdue invoices tracked.
- Percentage of due invoices with a follow-up action.
- Time taken to complete a counterparty check.
- Time taken to prepare an overdue receivables list.
- Customer-reported time saved.
- Amount collected after a reminder, recorded as an observed association, not automatically attributed as caused by the product.
- Trial-to-paid conversion and monthly retention.

## Initial go/no-go rule
Proceed beyond the pilot only if users repeatedly use the product for real work and at least three businesses are willing to pay. If users only like the concept but do not enter real counterparties or invoices, revisit the workflow before adding features.

---

# 3. Recommended Technical Foundation

The original project plan proposes React, Node.js/Express, MySQL, node-cron, Nodemailer, and an authorised GST data provider. This plan retains that direction while adding production-readiness requirements.

## Recommended architecture

**Frontend**
- React with TypeScript.
- Vite for the web application build.
- React Router for navigation.
- A consistent component system and accessible form controls.
- TanStack Query or an equivalent server-state library.
- React Hook Form plus schema validation for complex forms.

**Backend**
- Node.js with TypeScript.
- Express REST API.
- Central request validation and error handling.
- Service layer for business logic.
- Repository/data-access layer.
- Background job worker for reminders and scheduled tasks.

**Database**
- MySQL 8.
- Migrations tracked in source control.
- Foreign keys, indexes, transactions, and tenant-scoped queries.
- UTC timestamps stored consistently; display dates in the user's configured timezone.

**Infrastructure**
- GitHub repository with protected main branch.
- Separate development, staging, and production environments.
- Managed application hosting and managed MySQL for the pilot.
- Object storage for invoice files, with private access and expiring download links.
- Secrets stored in environment variables or a secrets manager, never committed.
- Error monitoring, structured logs, uptime checks, and database backups.

**Email and reminders**
- A transactional email provider with domain authentication.
- Email delivery events and retry handling.
- Scheduled jobs run in a worker, not as fragile browser timers.
- node-cron may be used for a small single-instance pilot, but use a durable job queue or managed scheduler before production scale.

**External GST data**
- Integrate only with an authorised/reputable provider whose contract permits the intended use.
- Confirm coverage, data fields, freshness, rate limits, caching rules, pricing, support, and production access before selecting.
- Never scrape or bypass CAPTCHA/security controls.
- Keep the provider behind an adapter so it can be replaced without rewriting business logic.

## Logical architecture

```text
React + TypeScript Web App
          |
          | HTTPS / REST
          v
Node.js + Express API
          |
          +-- Authentication and Authorisation
          +-- Tenant / Business Management
          +-- Counterparty Management
          +-- GST Verification Service
          +-- Risk Indicator Rules
          +-- Invoice and Receivables Service
          +-- Reminder and Notification Service
          +-- Audit Log Service
          |
          +--------------------+
          |                    |
          v                    v
       MySQL              Background Worker
          |                    |
          |                    +-- Scheduled reminders
          |                    +-- Email delivery
          |                    +-- Retry / failure handling
          |
          +-- Private Object Storage for invoice files

GST Provider API <----> GST Verification Adapter
Email Provider   <----> Notification Adapter
```

## Repository structure

Use a monorepo initially to keep the app manageable.

```text
supplier-check/
  apps/
    web/
      src/
        app/
        components/
        features/
          auth/
          dashboard/
          counterparties/
          verification/
          invoices/
          reminders/
          settings/
        hooks/
        lib/
        routes/
        styles/
    api/
      src/
        config/
        middleware/
        modules/
          auth/
          tenants/
          users/
          counterparties/
          gst/
          risk/
          invoices/
          reminders/
          audit/
        jobs/
        providers/
        database/
        utils/
      tests/
  packages/
    shared/
      src/
        schemas/
        types/
        constants/
  docs/
    product/
    architecture/
    decisions/
    api/
  infra/
  .env.example
  README.md
```

Do not create every folder empty on day one. Introduce modules as their phase begins.

---

# 4. Phase 0: Customer Discovery and Problem Validation

**Suggested duration:** 5–7 days  
**Goal:** Verify that the problem is frequent, costly, and important enough for a business to pay to solve.

## Tasks

1. Select one initial segment: small manufacturers or wholesalers in one Chennai cluster.
2. Identify 10–15 interview prospects through personal introductions, local business networks, industrial associations, and CA contacts.
3. Interview owners and accounts staff separately where possible.
4. Ask about the last real incident, not hypothetical interest.
5. Observe how they currently check counterparties and track receivables.
6. Ask permission to see a redacted sample invoice or spreadsheet.
7. Record the exact words users use to describe the problem.
8. Ask what software they already use and why it is or is not sufficient.
9. Test a clickable workflow prototype only after understanding the current process.
10. Ask for a paid pilot commitment, not just a statement that the idea is good.

## Interview questions

- Tell me about the last time you sold to a new buyer on credit.
- How did you check that business before agreeing?
- What information did you look for?
- What was difficult or time-consuming?
- Tell me about the last invoice that became overdue.
- How do you know whom to follow up with each day?
- Who sends reminders, and how?
- What happens when a customer disputes an invoice?
- Which accounting or ERP software do you currently use?
- What information would you not want to upload to a new platform?
- If this solved the problem, who would approve the purchase?
- Would you pay for a pilot? What would need to be true for you to pay?

## Deliverables

- Interview notes with permission and no unnecessary personal data.
- Problem frequency and severity summary.
- One chosen initial customer segment.
- Existing workflow map.
- Top three must-solve user problems.
- List of pilot prospects and next steps.
- Updated product scope.

## Acceptance criteria

- At least 10 interviews completed.
- At least 5 users describe the same recurring problem.
- At least 3 are willing to participate in a real pilot, with payment intent tested.
- One initial workflow is clearly more urgent than the others.

**Gate:** If the problem is not consistently painful, do not start building the full platform. Narrow the segment or focus on receivables first.

---

# 5. Phase 1: Product Definition, UX and Technical Design

**Suggested duration:** 4–6 days  
**Goal:** Convert validated problems into a small, testable product specification.

## Core screens

1. Sign up and sign in.
2. First-time business setup.
3. Main dashboard.
4. Add counterparty.
5. Counterparty profile.
6. Run GSTIN check.
7. Verification result and evidence.
8. Invoice list.
9. Add invoice.
10. CSV import and import preview.
11. Invoice details and payment status.
12. Reminder review and send.
13. Activity / audit history.
14. Team and account settings.

## Main navigation

- Overview
- Counterparties
- GST Checks
- Invoices
- Reminders
- Reports (basic)
- Settings

## UX requirements

- Use a professional, restrained light theme suitable for finance and operations software.
- Prioritise readability, clear status labels, dense but understandable tables, and fast data entry.
- Use consistent spacing, typography, button hierarchy, and form validation.
- Make empty, loading, success, error, and unavailable-data states explicit.
- Ensure responsive layouts for laptop and tablet; desktop is the first priority.
- Do not use colour alone to communicate risk.
- Do not display fake live data in production. Seed clearly labelled demo data only in demo mode.

## Data and domain decisions

Define these terms clearly:
- Workspace: the customer's tenant/account.
- Business profile: the legal/business identity owned by a workspace.
- Counterparty: a buyer or supplier the customer deals with.
- GST check: a dated request and response from a provider.
- Risk indicator: a rule-based observation supported by evidence.
- Invoice: a receivable or payable record.
- Payment: a full or partial settlement against an invoice.
- Reminder: an outbound communication event.
- Audit event: a record of a material user or system action.

## Deliverables

- Approved product requirements document.
- User flow diagrams.
- Wireframes for all MVP screens.
- Database entity relationship diagram.
- API contract draft.
- Data provider comparison.
- Security and privacy checklist.
- Definition of done for each feature.

## Acceptance criteria

A first-time user can understand the product's purpose and complete the proposed workflow from counterparty entry to invoice tracking in a clickable prototype.

---

# 6. Phase 2: Project Foundation, Authentication and Tenant Isolation

**Suggested duration:** 5–7 days  
**Goal:** Build a secure foundation before handling business and financial records.

## Tasks

1. Create the Git repository and monorepo structure.
2. Configure TypeScript, linting, formatting, and build scripts.
3. Configure local development environment and `.env.example`.
4. Create development and staging database environments.
5. Set up MySQL migrations and seed scripts.
6. Implement user registration, login, logout, and password reset.
7. Hash passwords with a modern password hashing algorithm such as Argon2id or bcrypt with appropriate settings.
8. Use secure, HTTP-only, SameSite cookies for browser sessions where applicable.
9. Implement workspace creation and membership.
10. Implement roles: Owner, Admin, and Member.
11. Enforce tenant ownership on every business-data query.
12. Add request validation, rate limits, central error handling, and security headers.
13. Add audit events for login, workspace creation, and membership changes.
14. Add automated tests for authorisation and tenant boundaries.

## Initial database entities

### users
- id
- name
- email
- password_hash
- email_verified_at
- created_at
- updated_at

### workspaces
- id
- name
- business_type
- timezone
- created_at
- updated_at

### workspace_members
- id
- workspace_id
- user_id
- role
- status
- created_at

### business_profiles
- id
- workspace_id
- legal_name
- trade_name
- gstin
- address fields as required
- created_at
- updated_at

### audit_logs
- id
- workspace_id
- actor_user_id
- action
- entity_type
- entity_id
- metadata_json
- created_at

All workspace-owned records must include `workspace_id` or be reachable only through a strictly validated workspace-owned parent.

## Security tests

- User A cannot read User B's workspace data by changing an ID.
- User A cannot update or delete User B's records.
- A member cannot perform owner-only actions.
- Passwords and secrets never appear in logs.
- Invalid or expired sessions are rejected.
- API validation rejects malformed inputs.
- Rate limits apply to authentication endpoints.

## Deliverables

- Working application shell.
- Authentication flow.
- Workspace setup.
- Role-based access control.
- Database migrations.
- Tenant isolation tests.
- Development setup guide.

## Acceptance criteria

A user can register, create a workspace, sign in, and access only records belonging to that workspace. Automated tests must prove cross-tenant access is blocked.

**Gate:** Do not integrate GST data or upload real invoices until tenant isolation has passed tests.

---

# 7. Phase 3: Counterparty Management and GST Verification

**Suggested duration:** 7–10 days  
**Goal:** Make the core “check before you transact” workflow reliable and explainable.

## Counterparty features

- Add buyer or supplier.
- Store GSTIN and business name.
- Search and filter counterparties.
- View profile and verification history.
- Edit permitted business notes and contact fields.
- Archive a counterparty without deleting financial history.
- Detect duplicate GSTINs within a workspace.

## GST provider selection checklist

Before choosing a provider, confirm:
- The provider is legitimate and authorised for the intended data access.
- Exact fields available for GSTIN lookup.
- Whether filing history is available and how far back it goes.
- Data freshness and timestamp semantics.
- Monthly/quarterly filing-frequency handling.
- API uptime, latency, rate limits, and support.
- Price per successful and failed request.
- Permitted caching and data retention.
- Production access and onboarding requirements.
- Contractual restrictions and audit requirements.

Do not assume all providers offer filing history. Verify with a test account and representative GSTINs.

## Provider adapter

Create a stable internal interface, for example:

```ts
interface GstProvider {
  verifyGstin(gstin: string): Promise<GstVerificationResult>;
}
```

Keep provider-specific request and response formats inside the adapter. The rest of the app must not depend on one vendor's raw response shape.

## Verification workflow

1. User enters a GSTIN.
2. Validate the format locally.
3. Confirm the user has permission to run a check.
4. Check whether a recent result can be reused under the provider's permitted caching terms.
5. Call the provider securely from the backend.
6. Normalise the provider response.
7. Save the raw response only if contractually permitted and necessary; otherwise store the minimum normalised fields.
8. Save source, checked time, status, and provider request reference.
9. Evaluate transparent risk rules.
10. Display evidence and limitations.
11. Allow a user to refresh a check when permitted.

## Verification statuses

Use distinct technical states:
- Verified: provider returned a valid response.
- Invalid: provider explicitly indicates invalid GSTIN.
- Unavailable: provider timed out or could not return data.
- Unknown: the available data does not support a conclusion.
- Stale: the stored result is older than the configured freshness window.

Do not conflate a provider outage with an invalid GSTIN.

## Risk indicator rules

Initial examples, subject to legal review and user research:
- Registration status reported as cancelled or suspended: significant compliance concern.
- Filing information indicates missed returns: show the exact periods and filing frequency used.
- Recently registered: show registration date as context, not proof of risk.
- Incomplete or stale provider data: show Unknown or Needs review.
- No observed red flags: say “No configured indicators found in the available data,” not “Safe.”

Every indicator must include:
- What was observed.
- Source.
- Date checked.
- Rule that produced the indicator.
- Data limitations.
- Suggested human next step.

## Deliverables

- Counterparty CRUD.
- GST provider adapter.
- GSTIN validation.
- Verification history.
- Evidence-based result page.
- Rule engine with unit tests.
- Provider error and retry handling.
- Usage and API cost tracking.

## Acceptance criteria

- Test valid, invalid, cancelled, suspended, stale, unavailable, and incomplete-data scenarios.
- A user can understand why each indicator appears.
- Provider failures never produce a positive/low-risk result.
- GST checks are workspace-scoped and audited.
- API keys remain server-side.

**Gate:** If reliable, compliant access to the required data is unavailable or too expensive, ship counterparty management and invoice tracking first, and keep GST verification disabled until resolved.

---

# 8. Phase 4: Invoice Management and Receivables

**Suggested duration:** 7–10 days  
**Goal:** Solve the “after you sell” workflow and create recurring product usage.

## Invoice features

- Create an invoice manually.
- Import invoices from CSV.
- Preview and validate CSV rows before committing.
- Map imported rows to counterparties.
- Detect likely duplicates.
- Store invoice number, issue date, due date, currency, subtotal, tax, total, and notes as needed.
- Track full, partial, and unpaid amounts.
- Mark invoice paid with payment date and reference.
- Record partial payments.
- View invoice timeline and changes.
- Filter by due date, overdue status, counterparty, and amount.
- Export filtered data.

## Invoice statuses

- Draft
- Open
- Partially paid
- Paid
- Overdue
- Cancelled

Status should be derived carefully from invoice dates, balances, and payment records. Avoid relying only on a manually editable status field.

## Additional database entities

### counterparties
- id
- workspace_id
- legal_name
- trade_name
- gstin
- party_type (buyer, supplier, both)
- contact_name
- email
- phone
- notes
- archived_at
- created_at
- updated_at

### gst_checks
- id
- workspace_id
- counterparty_id
- provider
- provider_reference
- verification_status
- normalised_data_json
- checked_at
- expires_at
- created_by

### risk_indicators
- id
- workspace_id
- gst_check_id
- code
- severity
- explanation
- evidence_json
- created_at

### invoices
- id
- workspace_id
- counterparty_id
- invoice_number
- invoice_date
- due_date
- currency
- total_amount
- notes
- created_by
- created_at
- updated_at

### payments
- id
- workspace_id
- invoice_id
- amount
- payment_date
- reference
- notes
- created_by
- created_at

### invoice_files
- id
- workspace_id
- invoice_id
- storage_key
- original_filename
- mime_type
- file_size
- uploaded_by
- created_at

## CSV import safeguards

- Provide a downloadable template.
- Validate required columns and data types.
- Preview rows before import.
- Show row-level errors.
- Prevent duplicate imports where possible.
- Do not silently discard invalid rows.
- Use a transaction or controlled batch process.
- Limit file size and row count.
- Scan or validate uploaded files and store them privately.
- Never trust file extensions alone to determine file type.

## Dashboard metrics

- Total outstanding receivables.
- Overdue receivables.
- Due in the next 7 days.
- Number of overdue invoices.
- Ageing buckets: 0–30, 31–60, 61–90, and 90+ days.
- Top counterparties by outstanding amount.
- Recent activity.

Make the meaning of every number clear. Exclude cancelled invoices and avoid double-counting partial payments.

## Acceptance criteria

- Manual invoice creation works.
- CSV import previews and validates data.
- Partial payments calculate remaining balance correctly.
- Dashboard totals reconcile with invoice and payment records.
- All invoice and payment data is tenant-isolated.
- Duplicate and malformed records are handled safely.

---

# 9. Phase 5: Reminder and Follow-up Engine

**Suggested duration:** 5–7 days  
**Goal:** Help users follow up consistently without accidental or inappropriate communication.

## MVP reminder workflow

1. User opens an unpaid or overdue invoice.
2. User chooses a reminder template.
3. System generates a draft using invoice facts.
4. User reviews recipient, channel, and message.
5. User approves and sends.
6. System records the request, provider response, and delivery status where available.
7. User can view reminder history.

## Reminder templates

- Upcoming due date.
- Due today.
- Overdue follow-up.
- Friendly second reminder.
- Payment received acknowledgement.

Templates must be editable and factual. Do not threaten, shame, or make unsupported legal claims.

## Reminder controls

- User approval required for each outbound reminder in MVP.
- Confirm recipient address before sending.
- Avoid duplicate sends.
- Store sent time and delivery status.
- Add retry limits and failure handling.
- Respect workspace notification preferences.
- Provide a way to pause reminders.
- Do not send after an invoice is marked fully paid.
- Handle partial payments by using the remaining balance.
- Add quiet hours and timezone-aware scheduling before automated schedules are enabled.

## Suggested data entities

### reminders
- id
- workspace_id
- invoice_id
- channel
- recipient
- template_key
- message_body
- scheduled_at
- approved_by
- approved_at
- sent_at
- provider_message_id
- delivery_status
- error_code
- created_at

### notification_preferences
- id
- workspace_id
- email_enabled
- default_reminder_policy
- quiet_hours
- timezone
- updated_at

## Technical requirements

- Use an idempotency key for each reminder send action.
- Use a durable job queue when moving beyond a single-instance pilot.
- Retry transient failures with bounded exponential backoff.
- Do not retry permanent failures indefinitely.
- Keep provider credentials in server-side secrets.
- Log metadata, not full sensitive invoice contents, wherever possible.

## Acceptance criteria

- User can preview, edit, approve, and send an email reminder.
- Every send has an audit trail.
- Duplicate sends are prevented.
- Paid invoices cannot receive an overdue reminder.
- Partial payment reminders show the correct remaining balance.
- Failed delivery is visible and recoverable.

**Gate:** Do not enable automatic WhatsApp reminders in the MVP. Add WhatsApp only after confirming provider requirements, template approval, consent, cost, and user demand.

---

# 10. Phase 6: Reports, Activity History and Operational Polish

**Suggested duration:** 4–6 days  
**Goal:** Make the product useful in a real business's weekly routine.

## Features

- Receivables ageing report.
- Outstanding amount by counterparty.
- Invoice due and overdue report.
- GST check history.
- Recent activity timeline.
- CSV export.
- Basic date filters.
- Business profile and user settings.
- Help/contact support entry.
- Clear empty states and onboarding guidance.

## Operational polish

- Add pagination to large tables.
- Add search and useful filters.
- Provide loading, error, retry, and empty states.
- Add confirmation for destructive actions.
- Use soft deletion or archiving for business records where appropriate.
- Add clear validation messages.
- Test on common desktop browsers and tablet widths.
- Ensure keyboard accessibility for critical workflows.

## Acceptance criteria

A business owner can use the dashboard to answer:
- How much are we owed?
- Which invoices are overdue?
- Which customers owe the most?
- What follow-ups have already been sent?
- Which counterparties need a fresh check?

---

# 11. Phase 7: Security, Privacy, Reliability and Compliance Review

**Suggested duration:** 5–7 days, then continuous  
**Goal:** Prepare for real customer data and responsible operation.

This phase is not optional and should begin earlier wherever possible.

## Security checklist

- Enforce HTTPS.
- Use secure password hashing.
- Protect sessions and cookies.
- Implement role-based access control.
- Enforce tenant isolation at every API and database access path.
- Validate all inputs on the server.
- Use parameterised database queries.
- Apply rate limits to login, verification, upload, and reminder endpoints.
- Restrict CORS to known frontend origins.
- Set security headers.
- Protect against CSRF where cookie-based authentication requires it.
- Keep secrets out of source control and logs.
- Encrypt data in transit and use managed encryption at rest.
- Restrict invoice file access using private storage and short-lived signed URLs.
- Validate file size, type, and content.
- Maintain audit logs for sensitive actions.
- Back up the database and test restoration.
- Monitor errors, latency, and failed jobs.
- Define a security incident response contact and process.

## Privacy and legal review

Before pilot:
- Publish a clear privacy notice and terms.
- Explain what business and personal data is collected and why.
- Collect only data necessary for the service.
- Define retention and deletion policies.
- Obtain appropriate consent or other valid legal basis where required.
- Review applicable Indian data-protection requirements, including the DPDP framework and rules in force at launch.
- Review GST provider contracts and data-use permissions.
- Review email and messaging provider terms.
- Provide a customer support and grievance contact.
- Do not sell or expose customer invoice or counterparty data.
- Do not claim the product provides a certified credit score or legal due diligence.

Get qualified legal advice for the final customer-facing terms and data-processing practices.

## Reliability checklist

- Health check endpoint.
- Database connection monitoring.
- Structured server logs.
- Error tracking.
- Background job failure alerts.
- Provider timeout and retry policy.
- Daily backups.
- Restore test.
- Staging environment.
- Release rollback procedure.

## Acceptance criteria

- Security review completed.
- Tenant isolation tests pass.
- Backup restore is demonstrated.
- Provider outage is handled without false results.
- Privacy notice and terms are available.
- Pilot data handling and support process are documented.

---

# 12. Phase 8: Pilot Deployment with Chennai MSMEs

**Suggested duration:** 2–4 weeks  
**Goal:** Validate real workflows with a small group of paying or committed pilot businesses.

## Pilot recruitment

Start with one industrial cluster and one segment. Potential routes:
- Direct introductions to manufacturers and wholesalers.
- Ambattur and Guindy industry networks.
- MSME associations such as AIEMA and TANSTIA.
- CA firms serving small businesses.
- Local entrepreneur and industrial events.

An association introduction is not an endorsement. Ask for permission to demonstrate the product and recruit interested members.

## Pilot offer

Offer a time-limited, clearly scoped pilot. Explain:
- What features are included.
- What data the customer needs to enter.
- What the product does and does not verify.
- What support is available.
- Whether the pilot is free or paid.
- What happens to customer data at the end of the pilot.

Do not promise recovery of overdue money or guaranteed fraud prevention.

## Onboarding checklist

1. Create workspace.
2. Set business profile.
3. Invite only necessary users.
4. Add 5–10 counterparties.
5. Run a small number of permitted GST checks.
6. Add or import real invoices with customer permission.
7. Review dashboard totals with the customer.
8. Send one approved reminder where appropriate.
9. Schedule a weekly feedback call.
10. Record friction and feature requests.

## Weekly pilot review

Ask:
- What did you use this week?
- What did you avoid using, and why?
- Did the result change a business action?
- Was any data incorrect or confusing?
- Did you save time?
- Would you continue using it next month?
- What would make you stop using it?

## Pilot success criteria

- 10 businesses onboarded or a smaller cohort with strong repeated usage.
- 3 or more paying customers or concrete paid commitments.
- Real counterparties and invoices entered.
- Weekly active use by target users.
- No severe security or data accuracy incidents.
- Clear evidence of time saved or improved follow-up discipline.

---

# 13. Phase 9: Pricing, Billing and Commercial Launch

**Suggested duration:** 1–2 weeks after pilot evidence  
**Goal:** Turn a validated workflow into a sustainable subscription business.

## Initial pricing hypotheses

These are prices to test, not confirmed market rates.

| Plan | Test price | Intended customer |
|---|---:|---|
| Starter | ₹499/month | Small business, low check volume |
| Growth | ₹999/month | Growing wholesaler or distributor |
| Professional | ₹1,999/month | Manufacturer with more users and records |
| Enterprise | Custom | Multi-entity or larger operations |

## Pricing design principles

- Include a fair monthly usage allowance.
- Set a clear price for additional GST checks if provider costs require it.
- Do not make the product's most important information inaccessible without warning.
- Avoid unlimited API usage until unit costs are understood.
- Consider annual pricing only after retention is demonstrated.
- Provide invoices and transparent subscription terms.

## Unit economics worksheet

Calculate these per paying workspace:

```text
Monthly revenue per workspace
- GST provider/API cost
- Email and messaging cost
- Hosting and database allocation
- File storage and bandwidth
- Payment processing fees
- Customer support allocation
= Contribution before acquisition costs

Contribution margin %
= Contribution / Monthly revenue
```

Also measure:
- Customer acquisition cost (CAC).
- Trial-to-paid conversion.
- Monthly logo churn.
- Monthly recurring revenue (MRR).
- Gross revenue retention.
- Expansion revenue.
- Payback period.

Do not assume attractive margins until real provider and hosting costs are measured.

## Acceptance criteria

- Pricing tested with real customers.
- API usage cost is measurable.
- Billing and cancellation terms are clear.
- Paid plan limits are enforced server-side.
- Support and refund processes are documented.

---

# 14. Phase 10: Expansion Roadmap, Only After Product-Market Evidence

Do not build all of these before the initial customer workflow is proven.

## Months 3–6: Workflow depth
- WhatsApp reminders after consent and provider approval.
- Recurring reminder schedules with approval controls.
- Better CSV templates and accounting exports.
- Multi-user workspaces.
- Customer-specific reminder templates.
- Receivables ageing and collection performance reports.

## Months 6–12: Integrations and multi-client operations
- Integrations with accounting platforms where APIs and partnerships permit.
- CA firm multi-workspace management.
- More advanced role and approval controls.
- Import reconciliation and duplicate detection improvements.
- Configurable risk policies.
- More robust audit and compliance exports.

## Year 2: Relationship intelligence
- Counterparty relationship history across a customer's own records.
- Payment behaviour analytics based only on legitimate, consented, contractually permitted data.
- Concentration and exposure monitoring.
- Cash-flow forecasting based on the customer's invoice history.
- Supplier dependency and operational risk indicators.
- API access for approved business customers.

## Years 3–5: Platform opportunity
- Broader India coverage.
- Industry-specific workflows.
- Deeper accounting and ERP ecosystem integrations.
- Partner distribution through CA and MSME networks.
- Carefully governed benchmarking only where data rights, aggregation, privacy, and consent permit.
- Potential expansion to other markets after local tax, data, and regulatory requirements are assessed.

A cross-customer reputation or credit network is not an automatic feature. It would require strong data rights, accuracy controls, dispute handling, consent, and legal review.

---

# 15. Product Backlog and Priority

## P0: Required for first real pilot
- Authentication and workspace isolation.
- Counterparty management.
- GST provider integration, if compliant data access is available.
- Evidence-based verification result.
- Manual invoice entry.
- CSV invoice import.
- Outstanding and overdue dashboard.
- Partial payment tracking.
- User-approved email reminders.
- Audit trail.
- Privacy and security baseline.

## P1: Add after pilot feedback
- Better reports and exports.
- Multiple team members.
- Recurring reminders.
- WhatsApp reminders.
- Accounting software integrations.
- More flexible permissions.
- Subscription billing.

## P2: Longer-term differentiators
- Cash-flow forecasting.
- Counterparty exposure analytics.
- Relationship intelligence.
- Configurable risk policies.
- CA firm portal.
- Partner APIs.
- Carefully governed aggregate benchmarks.

---

# 16. Antigravity Build Instructions

Use Antigravity as an implementation partner, but keep this roadmap and the Git repository as the source of truth.

## Rules for every Antigravity phase

1. Work only on the current phase.
2. Read the existing repository before editing.
3. Do not overwrite working features without explaining why.
4. Do not invent API responses or pretend integrations are live.
5. Use mock data only in clearly labelled development/demo mode.
6. Never commit secrets, API keys, customer data, or production exports.
7. Build reusable components and typed interfaces.
8. Add tests for business logic and permissions.
9. Run lint, type checks, tests, and production build before declaring completion.
10. Update README and relevant technical documentation.
11. List changed files, commands run, test results, known limitations, and next steps.
12. Stop at the phase boundary and wait for review before moving on.

## Master prompt for Antigravity

Copy this prompt at the start of the project:

```text
You are the senior product engineer and technical architect helping build
Supplier Check, a real B2B SaaS product for Indian MSMEs.

PRODUCT:
Supplier Check helps businesses verify available GST/business registration
information about buyers and suppliers before transactions, then track
invoices, outstanding balances, and approved payment follow-ups.

PRODUCT PRINCIPLES:
- Evidence-based verification, never unsupported fraud claims.
- Unknown data must remain Unknown, never Safe.
- Tenant isolation is mandatory.
- Customer data must be private and protected.
- Users approve outbound reminders.
- Build for real MSME workflows, not a portfolio demo.
- Do not invent live API integrations or market data.

TECH STACK:
- React + TypeScript frontend.
- Node.js + Express + TypeScript backend.
- MySQL database with migrations.
- Background worker for scheduled jobs.
- Authorised GST provider behind a backend adapter.
- Transactional email provider behind a notification adapter.

ENGINEERING REQUIREMENTS:
- Modular architecture.
- Server-side validation.
- Role-based access control.
- Workspace-level tenant isolation.
- Secure password handling and session management.
- Audit logs for sensitive actions.
- Automated tests.
- Structured error handling and logs.
- Environment-based configuration.
- No secrets in source control.
- Responsive, professional light-theme finance SaaS UI.
- Accessible forms, tables, and status indicators.

WORKING METHOD:
I will provide one implementation phase at a time.
Before coding, inspect the current repository and explain the files and
modules you intend to create or change.
Implement only the requested phase.
Do not skip acceptance criteria.
Do not silently remove existing working functionality.
Do not use fake production integrations.
After implementation, run available lint, type checks, tests, and build.
Report:
1. What was implemented.
2. Files created or modified.
3. Database changes and migrations.
4. API endpoints added or changed.
5. Tests and actual results.
6. Security considerations.
7. Known limitations.
8. Exact next step.

Do not proceed to the next phase until I explicitly approve the current one.
```

## Phase execution prompt template

Use this for each phase:

```text
Read the Supplier Check implementation roadmap.

We are currently implementing PHASE [NUMBER]: [PHASE NAME].

First inspect the existing repository and identify completed work.
Compare it against this phase's tasks and acceptance criteria.

Implement only this phase. Preserve existing working features.
Do not move to the next phase.

Use production-minded code, typed interfaces, validation, error handling,
tenant isolation, and tests wherever applicable.

Do not fake external integrations. If credentials or provider access are
missing, implement the adapter interface and a clearly labelled development
mock, then document exactly what remains.

At the end, run lint, type checking, tests, and production build.
Provide the actual results and list anything not completed.
Stop and wait for my approval.
```

---

# 17. Suggested 8-Week Build Schedule

This schedule assumes part-time development and timely access to a GST data provider. Provider onboarding or legal review may extend the schedule.

| Week | Focus | Exit result |
|---|---|---|
| 0 | Interviews and validation | Confirmed problem and pilot prospects |
| 1 | Product definition and UX | Approved workflows and technical design |
| 2 | Foundation and authentication | Secure workspace and login |
| 3 | Counterparties and GST checks | Evidence-based verification |
| 4 | Invoice creation and CSV import | Working invoice records |
| 5 | Receivables dashboard and payments | Reconciled outstanding balances |
| 6 | Email reminders and audit history | Controlled follow-up workflow |
| 7 | Security, QA and deployment | Pilot-ready staging/production |
| 8 | MSME pilot onboarding | Real usage and feedback |

Do not compress security or data-provider validation to meet the calendar. If the provider is delayed, continue with counterparty management and invoice tracking using clearly labelled test data, but do not present mock verification as live.

---

# 18. Definition of a Real Startup-Ready MVP

The MVP is ready for a controlled pilot only when all of the following are true:

- [ ] A real business can register and create its workspace.
- [ ] Workspace data is isolated and tested.
- [ ] A user can add and manage buyers and suppliers.
- [ ] GST verification uses a permitted live provider, or the feature is clearly disabled pending provider access.
- [ ] Every verification result shows source, timestamp, and limitations.
- [ ] Unknown and unavailable states are handled correctly.
- [ ] A user can create invoices manually.
- [ ] A user can import CSV invoices with a preview and error report.
- [ ] Partial payments and balances calculate correctly.
- [ ] Dashboard totals reconcile with the underlying records.
- [ ] A user can review and approve an email reminder.
- [ ] Duplicate reminder sends are prevented.
- [ ] Sensitive actions are recorded in an audit trail.
- [ ] Invoice files, if supported, are private.
- [ ] Backups and restore procedures are tested.
- [ ] Privacy notice, terms, and support contact are available.
- [ ] Error monitoring and basic operational alerts are configured.
- [ ] At least one real MSME has completed the core workflow.
- [ ] Pilot feedback is recorded and prioritised.

---

# 19. Immediate Next Actions

Do these in order. Do not begin by asking Antigravity to generate the entire platform in one prompt.

1. Create a private GitHub repository named `supplier-check`.
2. Save this roadmap in the repository as `docs/SUPPLIER_CHECK_IMPLEMENTATION_PLAN.md`.
3. Complete the first 10 customer interviews.
4. Choose the first customer segment and one industrial cluster.
5. Compare 2–3 GST API providers and test their permitted fields, costs, and terms.
6. Ask Antigravity to inspect the repository and implement Phase 1 only after discovery is complete.
7. Review every phase against its acceptance criteria before approving the next.

## Founder operating rule

**Build → Test with a real user → Measure → Improve → Charge.**

Do not measure progress by the number of screens or lines of code. Measure it by whether an MSME can use Supplier Check to make a better-informed business decision and manage its receivables with less effort.

The long-term ambition is to become a trusted business operations and relationship intelligence platform for MSMEs. The first product should remain narrow: reliable counterparty information and practical invoice follow-up.
