# Cloudasta Verify

**Check it before you pass it on.**

> **Prototype.** Every client, person, document and policy in Cloudasta Verify is fictional. It doesn't connect to Gmail, Drive, Gemini or any live company data. The records are built in to show how a connected version would behave.

## What it's for

Someone tells you a client's discount is approved, or that weekend support is included. Before you repeat it, Cloudasta Verify checks it against company records. It tells you what it could confirm and what it couldn't, and who can sort out the rest.

## How to use it

1. **Pick a question.** Choose one of the five questions on the home screen, or type a word like "discount" or "weekend" to find it.
2. **Add your situation.** Choose the client. For a discount, enter the percentage you're considering. For a migration date, you can enter the date you've been asked about, or leave it blank to check the scheduled date. Everything else (policies, agreements, approvals) is looked up for you.
3. **Click Verify.** You'll see a short answer at the top and a status label. Below them you'll see what was verified, what couldn't be verified, and the supporting records. Click any record to see the original text and why it matters.

Your client stays selected until you change it. Use **Edit details** to change the client or the amount, or **Verify another question** to start a new check.

## What the status means

| You see | It means | What to do |
|---|---|---|
| **Verified** (green) | A current, approved document answers the question. | You can share the answer. |
| **Approval pending** or **Readiness pending** (amber) | There's an answer, but it depends on an approval or sign-off that hasn't happened yet. | Don't confirm yet. Contact the person shown. |
| **Needs clarification**, e.g. "Missing migration type" (blue) | No current, approved document answers the question. | Don't promise anything. Contact the person shown. |
| **Conflicting records** (red) | Two equally official documents disagree. | Don't pick one yourself. Contact the people shown. |

## Getting it resolved

When something can't be verified, **Who can confirm this?** names the right person. Click **Draft clarification email** to get a ready-made email. It includes your question and the records that were found. Edit it as you like, then click **Copy email** or **Open in email app**. Nothing is ever sent automatically.

## Good to know

- It only answers **five example questions**, for three fictional clients: Larkfield Logistics, Harbor & Pine Legal and Brightwater Clinics.
- Each client is checked only against company-wide policies and **that client's own records**.
- Meeting notes and emails never override an approved document, even when they're newer.
- An approval only counts for the exact client and percentage it was given for.
- Results are worked out as of **December 18, 2026**, so they stay the same every time.

## If something looks wrong

- **The answer seems off:** open the supporting records and check with the owner named there.
- **Red message under the form:** choose a client. Enter the discount as a number from 0 to 100, like 15 or 12.5. Dates must be real and after December 18, 2026.
- **Copy doesn't work:** the message gets selected for you. Press Ctrl+C (or ⌘C on a Mac).
- **Anything else:** reload the page. Nothing is saved, so reloading is always safe. It's a single file (`index.html`) that works offline in Chrome, Edge, Safari or Firefox.
