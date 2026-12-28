# @unipile/n8n-nodes-unipile

Official n8n community node for the [Unipile API v2](https://developer.unipile.com/v2.0/): LinkedIn (Classic, Sales Navigator, Recruiter), WhatsApp, Facebook, Instagram, Telegram, Google Messages, Gmail/Outlook/IMAP and Google/Outlook Calendar, without an agent in the loop.

Maintained by Unipile under the [`unipile`](https://github.com/unipile) GitHub organization.

## Install

Community Nodes install guide: https://docs.n8n.io/integrations/community-nodes/installation/

In n8n: **Settings → Community Nodes → Install**, package name `@unipile/n8n-nodes-unipile`.

## Credentials

This node uses the Unipile API v2. Add a **Unipile API** credential with a single field:

- **API Key** — use a scoped key for the accounts this workflow needs. Some Core operations, including scope deletion, require a service key. Keep privileged credentials separate from account workflows.

Requests go to `https://api.unipile.com/v2` with the key in the `X-API-KEY` header; the key alone decides which accounts are visible. The credential test calls `GET https://api.unipile.com/v2/accounts`.

## Resources and operations

- **Account** — List, get, update and synchronize accounts.
- **LinkedIn Classic** — Get Profile, Search People/Companies/Jobs/Posts, Get Search Parameters (resolve a human filter like a location or company name to the provider ID search expects), Get Company Profile, Send/List/Accept Invitation, List My Relations, Get InMail Credits, List Contracts, profile views, company follow invitations and credits, job postings and applicants, poll votes.
- **LinkedIn Sales Navigator** — Search People (lead search on a Sales Navigator seat), Search From URL (paste a Sales Navigator results URL), Get Search Parameters, company search and lead/account lists.
- **LinkedIn Recruiter** — Search Candidates (talent search on a Recruiter contract), Search From URL, Get Search Parameters, hiring projects, job postings, applicants, apply starters and session sign-out.
- **Messaging** (WhatsApp, Instagram, Telegram and LinkedIn share the same routes) — List Chats, Get Chat, List Messages, Send Message, Start Chat, Forward Message, Add Reaction, Start Chat from Inbox, chat updates, invite links, chat pictures, requests, participants, pinning and starring.
- **Email** (Gmail, Outlook, any IMAP mailbox) — List Emails, List Folder Emails, Get Email, Send Email, Mark as Read/Unread, List Folders, Create Draft and Update Draft.
- **Calendar** (Google, Outlook) — List Calendars, Get Calendar, List Events, Create/Update/Delete Event, RSVP Event.
- **Post** — Create Post, Get Post, Comment Post, List Comments, Add Reaction, stories, draft resolution, reposts, replies, comment pinning and reaction management.
- **Facebook** and **Instagram** — searches for people, pages, posts, reels and hashtags where available.
- **User** — profile updates, presence, blocking and unblocking.
- **Group**, **Community** and **Social Event** — members, linked chats, join requests, group posts, social events and invitations. Use Calendar for Google and Outlook appointments.
- **WhatsApp Channel** — list and retrieve channels and messages, publish a channel message.
- **Outlook Category** — list, create and delete categories, list category emails.
- **Authentication**, **Scope** and **Webhook** — auth links, intents and checkpoints, scope deletion, webhook destinations, delivery history and replay.
- **Any Endpoint** — method + path + query + body passthrough on `https://api.unipile.com/v2`, for anything not covered above yet (for example, resume downloads). It is the same request you would send from your own code.

Methods operations take an **Account ID** (`unipile_account_id` from List Accounts). Core operations ask for identifiers only where required. Available operations depend on the provider, connected account and API key permissions.

### Webhook delivery

- For replay, enter an Endpoint ID or explicitly enable **Replay to All Eligible Endpoints**.
- When creating a destination, enter an Account Scope ID or select **Use API Key Scope**. With a service key, this selects the application. Provide a nonempty array of Account IDs or enable **All Accounts** to include current and future accounts. On update, omit both to keep the current selection.
- Webhook endpoint responses omit signing secrets by default, including standard endpoint responses from **Any Endpoint**. Enable **Include Webhook Signing Secrets** only if downstream nodes and execution history may receive them.

### Request fields

- Use **Additional Options** or **Additional Fields** for optional parameters. Existing version 1 nodes keep their original inputs. New nodes use version 1.1. When upgrading a node, move its optional values into the corresponding collections before running it.
- For **Any Endpoint**, add query and body parameters by name and select a type for each. For example, set `limit` to Number with value `20`. Use the same controls for LinkedIn search filters.
- For calendar events, enter ISO dates or timestamps. Select **Additional Options** to set location, timezone, attendees or recurrence. **Update Event** sends only the selected changes.
- To paginate a supported search, map the previous response cursor into **Cursor**. The node sends it in the query, separately from search filters.
- For **Send Invitation → Specifics**, add a parameter named `linkedin`, choose `object` and supply an expression returning `{ "user_email": "person@example.com" }`. For **Attachments**, add a file with its name, MIME type and base64 content. On a draft, replacement files overwrite existing attachments. Choose **Remove All Attachments** to clear the list. **Get a Chat Picture** returns binary data in `data`.
- **Start Chat from Inbox** accepts a single recipient ID or comma-separated group IDs, like **Start Chat**. For **Add a Chat to a Community**, supply either an existing chat ID or a new chat name.
- Use protected expressions for credentials, checkpoint secrets, device sessions and proxy configurations. Masking a workflow field does not encrypt its stored value. Prefer hosted auth links where possible.

## Example: LinkedIn Recruiter search wired to a Slack digest

1. **Unipile → LinkedIn Recruiter → Search Candidates**, with keywords and a resolved location/seniority filter from **Get Search Parameters**.
2. **Unipile → LinkedIn Classic → Get Profile** on each result needing enrichment.
3. Format and send to **Slack**.

## Compatibility

- `n8n-workflow` peer dependency, n8n Nodes API version 1.
- Node.js ≥ 18.10.

## Resources

- Unipile MCP (for building the integration itself from a coding agent): https://github.com/unipile/unipile-mcp
- Official SDKs: [Node.js/TypeScript](https://github.com/unipile/unipile-node-sdk), [Python](https://github.com/unipile/unipile-python)
- n8n community nodes docs: https://docs.n8n.io/integrations/#community-nodes

## License

MIT
