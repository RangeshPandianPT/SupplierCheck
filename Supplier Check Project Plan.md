# Supplier Check: Project Build Plan

**Idea:** Check before you sell, chase after you sell.
A web app where a small business checks a buyer or supplier by GSTIN, then tracks and follows up unpaid invoices.

## 1. Problem and users
- Small firms give credit or advances without knowing if the other party is reliable.
- Late payments lock up their cash.
- **First users:** small manufacturers and wholesalers in one Chennai cluster (Ambattur or Guindy), and CA firms.

## 2. Validate first (week 0)
Talk to 10 business owners or CAs before coding.
- Who paid you late last quarter, and what did you do?
- Have you lost money or tax credit because of a supplier?
- How do you check a new party today?
- Would you pay monthly for this? How much?

**Go ahead if** at least 3 agree to try a paid pilot.

## 3. Version 1 scope
| Build | Leave for later |
|---|---|
| Sign up and login | Machine learning score |
| GSTIN check with filing history | Legal case search |
| Rule-based risk result | TReDS integration |
| Invoice upload (CSV first) | WhatsApp reminders |
| Dues dashboard | Mobile app |
| Email reminders | Online payments |

## 4. Main flow
1. User enters a GSTIN.
2. App fetches registration status and filing history.
3. App shows **Safe**, **Caution** or **Avoid**, with reasons.
4. User uploads invoices.
5. App shows what is due and overdue, and sends reminders the user has approved.

## 5. Tech stack
- **Frontend:** React
- **Backend:** Node.js with Express
- **Database:** MySQL
- **Scheduled jobs:** node-cron
- **Email:** Nodemailer with an email service
- **GST data:** an authorised or reputable third-party API provider

## 6. Database tables
| Table | Main fields |
|---|---|
| users | id, name, email, password_hash |
| businesses | id, user_id, name, gstin |
| parties | id, business_id, gstin, legal_name, status |
| gst_checks | id, party_id, filing_data, result, reasons, checked_at |
| invoices | id, business_id, party_id, number, amount, issue_date, due_date, paid_at |
| reminders | id, invoice_id, channel, scheduled_at, sent_at |

## 7. API routes
| Method | Route | Purpose |
|---|---|---|
| POST | /auth/register | Create account |
| POST | /auth/login | Sign in |
| POST | /checks | Check a GSTIN |
| GET | /parties/:id | Party details and check history |
| POST | /invoices/upload | Import CSV |
| GET | /dashboard | Due and overdue totals |
| PATCH | /invoices/:id | Mark as paid |
| POST | /invoices/:id/remind | Send a reminder |

## 8. Risk rules (starting point, adjust after interviews)
| Condition | Result |
|---|---|
| GSTIN cancelled or suspended | Avoid |
| 2 or more recent returns missed | Caution |
| Registered less than 6 months ago | Caution |
| None of the above | Safe (no red flags found) |

Check filing frequency (monthly or quarterly) before counting a return as missed. If data cannot be fetched, show **Unknown**, never Safe.

## 9. Timeline (part-time estimate)
| Week | Work | Done when |
|---|---|---|
| 1 | Interviews, choose API provider, wireframes | Provider tested with real GSTINs |
| 2 | Project setup, database, login | A user can sign in |
| 3 | GSTIN check and risk rules | A result shows with reasons |
| 4 | CSV upload and invoices | Invoices save correctly |
| 5 | Dashboard and reminders | Overdue emails send once |
| 6 | Testing and deployment | Live link works |
| 7-8 | Pilot with real users, fix issues | Feedback from pilot users |

## 10. Testing and safety
- Hash passwords and keep API keys on the server.
- Make sure one business can never see another's data.
- Test bad GSTINs, API failures, duplicate invoices and paid invoices.
- Show facts and reasons. Do not label any company a "fraud".
- Read the data provider's terms. Do not use captcha-bypassing scrapers.

## 11. Pricing to test
₹499 to ₹1,999 a month. This is a guess to check in interviews. Include a limit on GST checks, because each API call has a cost.

## 12. Success measures for the pilot
- 10 businesses try it
- 3 or more pay
- Users return weekly
- Overdue amount recovered after reminders

## 13. Next three steps
1. Book 10 interviews.
2. Compare 2 or 3 GST API providers on price and data.
3. Sketch the check screen and dashboard.
