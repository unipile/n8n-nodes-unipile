import type {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  INodeProperties,
  INodeType,
  INodeTypeDescription,
} from "n8n-workflow";
import { NodeConnectionTypes, NodeOperationError } from "n8n-workflow";
import { compact, parseJson, unipileAnyEndpoint, unipileControlPlane, unipileMethod } from "./GenericFunctions";
import { EXTENSIONS, ROUTES } from "./routes";
import { isCollection, needsAccount, operationOptions, parameters, recipients, requestPath, RESOURCES, routeFields, WEBHOOK_OUTPUTS } from "./parameters";

const show = (resource: string, operation?: string) => ({ show: { resource: [resource], ...(operation ? { operation: [operation] } : {}) } });

const accountIdField = (resource: string) => ({
  displayName: "Account ID",
  name: "accountId",
  type: "string" as const,
  default: "",
  required: true,
  description: "The connected Unipile account this call runs on (from Account → List). Every LinkedIn/messaging/email/calendar/post call needs one.",
  displayOptions: { show: { resource: [resource] } },
});

// Keep the original editor fields on saved v1 nodes. New nodes only read the collection.
function additionalOptions(resource: string, operation: string[], options: INodeProperties[]): INodeProperties[] {
  const conditions = { resource: [resource], ...(operation.length ? { operation } : {}) };
  const displayOptions = { show: { ...conditions, "@version": [1] } };
  const legacy: INodeProperties[] = [];
  if (resource === "webhook") return [{
    displayName: "Additional Options", name: "additionalOptions", type: "collection",
    placeholder: "Add Option", default: {}, options, noDataExpression: true,
    displayOptions: { show: conditions },
  }];
  if (resource === "calendar" && operation[0] !== "listEvents") {
    if (operation[0] === "createEvent") legacy.push({ ...textOption("Attendee Emails", "attendees"), displayOptions });
    legacy.push(legacyObject("Fields", "eventFields", displayOptions));
  } else {
    for (const option of options) {
      if (option.name === "filterRows") legacy.push(legacyObject("Additional Filters", "filters", displayOptions));
      else if (option.name === "queryRows") legacy.push(legacyObject("Query", "anyQuery", displayOptions));
      else if (option.name === "bodyRows") legacy.push(legacyObject("Body", "anyBody", displayOptions));
      else legacy.push({ ...option, displayOptions });
    }
  }
  return [...legacy, {
    displayName: "Additional Options", name: "additionalOptions", type: "collection",
    placeholder: "Add Option", default: {}, options, noDataExpression: resource === "anyEndpoint",
    displayOptions: { show: { ...conditions, "@version": [1.1] } },
  }];
}

function legacyObject(displayName: string, name: string, displayOptions: INodeProperties["displayOptions"]): INodeProperties {
  return { displayName, name, type: "json", default: "{}", displayOptions };
}

function textOption(displayName: string, name: string): INodeProperties {
  return { displayName, name, type: "string", default: "" };
}

function choice(displayName: string, name: string, values: string[]): INodeProperties {
  return {
    displayName, name, type: "options", default: values[0],
    options: values.map(value => ({ name: value, value })),
  };
}

const signingSecrets: INodeProperties = {
  displayName: "Include Webhook Signing Secrets", name: "includeSigningSecrets", type: "boolean", default: false,
  noDataExpression: true,
  description: "Whether to expose webhook signing secrets to downstream nodes and execution history",
};

const [replayAll, useKeyScope, allAccounts]: INodeProperties[] = [
  {
    displayName: "Replay to All Eligible Endpoints", name: "replayAll", type: "boolean", default: false,
    noDataExpression: true,
    description: "Whether to replay to every matching application endpoint. Otherwise provide Endpoint ID in Additional Fields.",
  },
  {
    displayName: "Use API Key Scope", name: "useKeyScope", type: "boolean", default: false,
    noDataExpression: true,
    description: "Whether to use the key's own scope or the entire application for a service key. Otherwise provide Account Scope ID.",
  },
  {
    displayName: "All Accounts", name: "allAccounts", type: "boolean", default: false,
    noDataExpression: true,
    description: "Whether to include all current and future accounts in this scope or application. Otherwise provide Account IDs on creation or omit on update to keep the selection.",
  },
];

function eventFields(operation: string): INodeProperties[] {
  return [
    ...(operation === "updateEvent" ? [
      textOption("Title", "title"), textOption("Start (ISO 8601)", "start"), textOption("End (ISO 8601)", "end"),
    ] : []),
    { ...textOption("Attendee Emails", "attendees"), description: "Comma-separated email addresses" },
    textOption("Body", "body"),
    textOption("Location", "location"),
    textOption("Timezone", "timezone"),
    textOption("Background Color", "background_color"),
    choice("Transparency", "transparency", ["opaque", "transparent"]),
    choice("Visibility", "visibility", ["private", "public"]),
    choice("Notify", "notify", ["none", "externalOnly", "all"]),
    { displayName: "Hide Attendee List", name: "is_attendees_list_hidden", type: "boolean", default: false },
    { ...textOption("Recurrence", "recurrence"), description: "One recurrence rule per line", typeOptions: { rows: 3 } },
  ];
}

function parameterRows(displayName: string, name: string): INodeProperties {
  return {
    displayName, name, type: "fixedCollection", default: {}, placeholder: "Add Parameter",
    typeOptions: { multipleValues: true },
    options: [{
      displayName: "Parameter", name: "parameters",
      values: [
        { ...textOption("Name", "key"), required: true },
        choice("Type", "kind", ["string", "number", "boolean", "null", "string list", "object", "array"]),
        { ...textOption("Value", "value"), displayOptions: { show: { kind: ["string", "string list", "object", "array"] } } },
        { displayName: "Value", name: "numericValue", type: "number", default: 0, displayOptions: { show: { kind: ["number"] } } },
        { displayName: "Value", name: "booleanValue", type: "boolean", default: false, displayOptions: { show: { kind: ["boolean"] } } },
      ],
    }],
    description: "Use comma-separated values for string lists and expressions returning objects or arrays for nested values",
  };
}

function searchOptions(resource: string, operations: string[]): INodeProperties[] {
  return additionalOptions(resource, operations, [textOption("Keywords", "keywords"), parameterRows("Filters", "filterRows")]);
}

function readRows(input: unknown): IDataObject {
  const result: IDataObject = {};
  if (input === undefined || (isCollection(input) && !Object.keys(input).length)) return result;
  if (!isCollection(input) || !Array.isArray(input.parameters)) throw new Error("Invalid parameter collection");
  for (const row of input.parameters) {
    if (!isCollection(row)) throw new Error("Invalid parameter");
    const key = String(row.key ?? "").trim();
    if (!key || key in result) throw new Error("Provide a unique parameter name");
    const value = row.value;
    const raw = String(value ?? "").trim();
    switch (row.kind) {
      case "string": result[key] = String(value ?? ""); break;
      case "number":
        if (typeof row.numericValue !== "number" || !Number.isFinite(row.numericValue)) throw new Error(key + " must be a number");
        result[key] = row.numericValue;
        break;
      case "boolean":
        if (typeof row.booleanValue !== "boolean") throw new Error(key + " must be true or false");
        result[key] = row.booleanValue;
        break;
      case "null": result[key] = null; break;
      case "string list": result[key] = raw.split(",").map(item => item.trim()).filter(Boolean); break;
      case "object":
        if (!isCollection(value)) throw new Error(key + " requires an object expression");
        result[key] = value;
        break;
      case "array":
        if (!Array.isArray(value)) throw new Error(key + " requires an array expression");
        result[key] = value;
        break;
      default: throw new Error("Select a parameter type");
    }
  }
  return result;
}

function normalizeEventTimes(body: IDataObject): IDataObject {
  for (const key of ["start", "end"]) {
    const value = body[key];
    if (typeof value !== "string") continue;

    const time = value.trim();
    if (!time) throw new Error(`Event ${key} cannot be empty`);
    body[key] = /^\d{4}-\d{2}-\d{2}$/.test(time)
      ? { type: "date", date: time }
      : { type: "datetime", date_time: time };
  }
  return body;
}

function withoutSigningSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutSigningSecrets);
  if (!value || typeof value !== "object") return value;

  const endpoint = { ...value };
  if ("secret" in endpoint) delete endpoint.secret;
  if ("data" in endpoint && Array.isArray(endpoint.data)) {
    endpoint.data = endpoint.data.map(withoutSigningSecrets);
  }
  return endpoint;
}

const resourceOptions = [
  ...RESOURCES.map(({ name, value }) => ({ name, value })),
  { name: "Account", value: "account" },
  { name: "Any Endpoint", value: "anyEndpoint" },
  { name: "Calendar", value: "calendar" },
  { name: "Email", value: "email" },
  { name: "LinkedIn Classic", value: "linkedinClassic" },
  { name: "LinkedIn Recruiter", value: "linkedinRecruiter" },
  { name: "LinkedIn Sales Navigator", value: "linkedinSalesNavigator" },
  { name: "Messaging", value: "messaging" },
  { name: "Post", value: "post" },
  
].sort((a, b) => a.name.localeCompare(b.name));

export class Unipile implements INodeType {
  description: INodeTypeDescription = {
    displayName: "Unipile",
    name: "unipile",
    icon: { light: "file:unipile.svg", dark: "file:unipile.svg" },
    group: ["transform"],
    version: [1, 1.1],
    subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
    description: "Messaging, social, search, email, calendar and account operations through the Unipile API v2",
    defaults: { name: "Unipile" },
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    usableAsTool: true,
    credentials: [{ name: "unipileApi", required: true }],
    properties: [
      {
        displayName: "Resource",
        name: "resource", required: true,
        type: "options",
        noDataExpression: true,
        options: resourceOptions,
        default: "linkedinClassic",
      },

      // ---- Account (control plane, no account_id field) ----
      {
        displayName: "Operation",
        name: "operation", required: true,
        type: "options",
        noDataExpression: true,
        displayOptions: show("account"),
        options: [
          { name: "List Accounts", value: "list", action: "List connected accounts", description: "Every account reachable with this API key, with its unipile_account_id" },
          { name: "Get Account", value: "get", action: "Get one account", description: "Status, provider and identifier of one connected account" },
          ...operationOptions("account"),
        ],
        default: "list",
      },
      { displayName: "Account ID", name: "getAccountId", type: "string", default: "", required: true, description: 'ID of the account, from List Accounts', displayOptions: show("account", "get") },

      // ---- LinkedIn Classic ----
      accountIdField("linkedinClassic"),
      {
        displayName: "Operation",
        name: "operation", required: true,
        type: "options",
        noDataExpression: true,
        displayOptions: show("linkedinClassic"),
        options: [
          { name: "Accept Invitation", value: "acceptInvitation", action: "Accept a received invitation", description: 'ID of the request, from List Invitations (received)' },
          { name: "Get Company Profile", value: "getCompanyProfile", action: "Get a company profile" },
          { name: "Get InMail Credits", value: "getInmailCredits", action: "Get inmail credits", description: "Remaining InMail balance for this account" },
          { name: "Get Profile", value: "getProfile", action: "Get a linkedin profile", description: "By public identifier (from a profile URL) or provider user ID; returns the stable ID used by write actions" },
          { name: "Get Search Parameters", value: "getSearchParameters", action: "Resolve a classic search filter", description: "Turns a human filter (location, company, industry…) into the provider ID search expects" },
          { name: "List Contracts", value: "listContracts", action: "List available linkedin contracts", description: "Classic, Recruiter or Sales Navigator seats on this account" },
          { name: "List Invitations", value: "listInvitations", action: "List sent or received invitations" },
          { name: "List My Relations", value: "listRelations", action: "List connections", description: "Of the connected account, or of another user_id" },
          { name: "Search Companies", value: "searchCompanies", action: 'Search companies' },
          { name: "Search Jobs", value: "searchJobs", action: 'Search job postings' },
          { name: "Search People", value: "searchPeople", action: 'Search people', description: "Classic LinkedIn people search — keywords and provider filter IDs" },
          { name: "Search Posts", value: "searchPosts", action: 'Search posts' },
          { name: "Send Invitation", value: "sendInvitation", action: "Send a connection request" },
          ...operationOptions("linkedinClassic"),
        ],
        default: "getProfile",
      },
      { displayName: "Profile ID or Public Identifier", name: "userId", type: "string", default: "", required: true, placeholder: "john-doe, or ACoAA…", description: "The part after /in/ in the profile URL, or a stable provider user ID returned by a previous call", displayOptions: show("linkedinClassic", "getProfile") },
      { displayName: "Company ID or Identifier", name: "companyId", type: "string", default: "", required: true, displayOptions: show("linkedinClassic", "getCompanyProfile") },
      ...searchOptions("linkedinClassic", ["searchPeople", "searchCompanies", "searchJobs", "searchPosts"]),

      { displayName: "Parameter Type", name: "parameterType", type: "string", default: "LOCATION", description: 'E.g. LOCATION, COMPANY, INDUSTRY, SCHOOL — see the Unipile LinkedIn search parameters reference.', required: true, displayOptions: show("linkedinClassic", "getSearchParameters") },
      ...additionalOptions("linkedinClassic", ["getSearchParameters"], [
        { displayName: "Query", name: "parameterQuery", type: "string", default: "", description: "Free-text to resolve, e.g. a company name" },
      ]),
      ...additionalOptions("linkedinClassic", ["listInvitations"], [
        { displayName: "Type", name: "invitationType", type: "options", options: [{ name: "Received", value: "received" }, { name: "Sent", value: "sent" }], default: "received" },
      ]),
      { displayName: "Request ID", name: "requestId", type: "string", default: "", required: true, description: 'ID of the request, from List Invitations (received)', displayOptions: show("linkedinClassic", "acceptInvitation") },
      ...additionalOptions("linkedinClassic", ["listRelations"], [
        { displayName: "User ID", name: "relationsUserId", type: "string", default: "me", description: "Leave as \"me\" for the connected account's own relations" },
      ]),
      { displayName: "Recipient User ID", name: "inviteUserId", type: "string", default: "", required: true, description: "Stable provider user ID returned by Get Profile / Search People, never a URL or a name", displayOptions: show("linkedinClassic", "sendInvitation") },
      ...additionalOptions("linkedinClassic", ["sendInvitation"], [
        { displayName: "Message", name: "inviteMessage", type: "string", default: "", typeOptions: { rows: 3 } },
      ]),

      // ---- LinkedIn Sales Navigator ----
      accountIdField("linkedinSalesNavigator"),
      {
        displayName: "Operation",
        name: "operation", required: true,
        type: "options",
        noDataExpression: true,
        displayOptions: show("linkedinSalesNavigator"),
        options: [
          { name: "Get Search Parameters", value: "getSearchParameters", action: "Resolve a sales navigator search filter" },
          { name: "Search From URL", value: "searchFromUrl", action: "Run a sales navigator search from a url", description: "Paste a Sales Navigator search results URL the user already built" },
          { name: "Search People", value: "searchPeople", action: 'Search leads', description: "Requires a Sales Navigator seat on the connected account" },
          ...operationOptions("linkedinSalesNavigator"),
        ],
        default: "searchPeople",
      },
      ...searchOptions("linkedinSalesNavigator", ["searchPeople"]),

      { displayName: "Search URL", name: "searchUrl", type: "string", default: "", required: true, displayOptions: show("linkedinSalesNavigator", "searchFromUrl") },
      { displayName: "Parameter Type", name: "parameterType", type: "string", default: "LOCATION", required: true, displayOptions: show("linkedinSalesNavigator", "getSearchParameters") },
      ...additionalOptions("linkedinSalesNavigator", ["getSearchParameters"], [
        { displayName: "Query", name: "parameterQuery", type: "string", default: "" },
      ]),

      // ---- LinkedIn Recruiter ----
      accountIdField("linkedinRecruiter"),
      {
        displayName: "Operation",
        name: "operation", required: true,
        type: "options",
        noDataExpression: true,
        displayOptions: show("linkedinRecruiter"),
        options: [
          { name: "Get Search Parameters", value: "getSearchParameters", action: "Resolve a recruiter search filter" },
          { name: "Search Candidates", value: "searchPeople", action: 'Search candidates', description: "Get profile / search talent as a Recruiter seat — requires a Recruiter contract on the connected account" },
          { name: "Search From URL", value: "searchFromUrl", action: "Run a recruiter search from a url", description: "Paste a Recruiter search results URL the user already built" },
          ...operationOptions("linkedinRecruiter"),
        ],
        default: "searchPeople",
      },
      ...searchOptions("linkedinRecruiter", ["searchPeople"]),

      { displayName: "Search URL", name: "searchUrl", type: "string", default: "", required: true, displayOptions: show("linkedinRecruiter", "searchFromUrl") },
      { displayName: "Parameter Type", name: "parameterType", type: "string", default: "LOCATION", required: true, displayOptions: show("linkedinRecruiter", "getSearchParameters") },
      ...additionalOptions("linkedinRecruiter", ["getSearchParameters"], [
        { displayName: "Query", name: "parameterQuery", type: "string", default: "" },
      ]),

      // ---- Messaging ----
      accountIdField("messaging"),
      {
        displayName: "Operation",
        name: "operation", required: true,
        type: "options",
        noDataExpression: true,
        displayOptions: show("messaging"),
        options: [
          { name: "Add Reaction", value: "addReaction", action: "React to a message", description: "WhatsApp, Instagram, Telegram or LinkedIn message" },
          { name: "Forward Message", value: "forwardMessage", action: "Forward a message to another chat" },
          { name: "Get Chat", value: "getChat", action: "Get one chat" },
          { name: "List Chats", value: "listChats", action: 'List chats', description: "Same shared inbox routes across every messaging provider on this account" },
          { name: "List Messages", value: "listMessages", action: "List messages of a chat" },
          { name: "Send Message", value: "sendMessage", action: "Send a message in an existing chat" },
          { name: "Start Chat", value: "startChat", action: 'Start a chat and send a message', description: "Creates the chat if it doesn't exist yet, from provider user ID(s)" },
          ...operationOptions("messaging"),
        ],
        default: "sendMessage",
      },
      { displayName: "Chat ID", name: "chatId", type: "string", default: "", required: true, displayOptions: { show: { resource: ["messaging"], operation: ["getChat", "listMessages", "sendMessage", "forwardMessage", "addReaction"] } } },
      { displayName: "Message ID", name: "messageId", type: "string", default: "", required: true, displayOptions: show("messaging", "forwardMessage") },
      { displayName: "Message ID", name: "messageId", type: "string", default: "", required: true, displayOptions: show("messaging", "addReaction") },
      { displayName: "Target Chat ID", name: "targetChatId", type: "string", default: "", required: true, description: "Chat to forward the message into", displayOptions: show("messaging", "forwardMessage") },
      { displayName: "Reaction", name: "reaction", type: "string", default: "👍", required: true, displayOptions: show("messaging", "addReaction") },
      { displayName: "Recipient Provider User ID(s)", name: "usersIds", type: "string", default: "", required: true, description: "Stable provider user ID (from a profile/contact resolver), comma-separated for a group; never a display name or phone in plain text", displayOptions: show("messaging", "startChat") },
      ...additionalOptions("messaging", ["sendMessage", "startChat"], [
        { displayName: "Text", name: "text", type: "string", default: "", description: "Leave empty for attachments or a chat without a first message where supported", typeOptions: { rows: 4 } },
      ]),
      ...additionalOptions("messaging", ["listChats"], [
        { displayName: "Limit", name: "limit", type: "number", description: 'Max number of results to return', default: 50, typeOptions: { minValue: 1, maxValue: 250 } },
      ]),

      // ---- Email ----
      accountIdField("email"),
      {
        displayName: "Operation",
        name: "operation", required: true,
        type: "options",
        noDataExpression: true,
        displayOptions: show("email"),
        options: [
          { name: "Get Email", value: "get", action: "Read one email" },
          { name: "List Emails", value: "list", action: 'List emails' },
          { name: "List Folder Emails", value: "listFolderEmails", action: "List the emails of one folder" },
          { name: "List Folders", value: "listFolders", action: "List mailbox folders" },
          { name: "Mark as Read", value: "markRead", action: "Mark an email as read" },
          { name: "Mark as Unread", value: "markUnread", action: "Mark an email as unread" },
          { name: "Send Email", value: "send", action: "Send an email" },
          ...operationOptions("email"),
        ],
        default: "list",
      },
      ...additionalOptions("email", ["list", "listFolderEmails"], [
        { displayName: "Limit", name: "limit", type: "number", description: 'Max number of results to return', default: 50, typeOptions: { minValue: 1, maxValue: 250 } },
      ]),
      { displayName: "Folder ID", name: "folderId", type: "string", default: "", required: true, description: 'ID of the folder, from List Folders; never a folder display name', displayOptions: show("email", "listFolderEmails") },
      { displayName: "Email ID", name: "emailId", type: "string", default: "", required: true, displayOptions: show("email", "get") },
      { displayName: "Email ID", name: "emailId", type: "string", default: "", required: true, displayOptions: show("email", "markRead") },
      { displayName: "Email ID", name: "emailId", type: "string", default: "", required: true, displayOptions: show("email", "markUnread") },
      { displayName: "To", name: "to", type: "string", default: "", required: true, description: "Comma-separated addresses", displayOptions: show("email", "send") },
      ...additionalOptions("email", ["send"], [
        { displayName: "CC", name: "cc", type: "string", default: "" },
        { displayName: "BCC", name: "bcc", type: "string", default: "" },
        { displayName: "Subject", name: "subject", type: "string", default: "" },
        { displayName: "Plain Text", name: "plainText", type: "string", default: "", typeOptions: { rows: 6 } },
        { displayName: "HTML", name: "html", type: "string", default: "", typeOptions: { rows: 6 } },
        { displayName: "Reply To Message ID", name: "replyToMessageId", type: "string", default: "", description: "Legacy reply identifier. For new workflows use Reply To Provider ID under Additional Fields." },
      ]),

      // ---- Calendar ----
      accountIdField("calendar"),
      {
        displayName: "Operation",
        name: "operation", required: true,
        type: "options",
        noDataExpression: true,
        displayOptions: show("calendar"),
        options: [
          { name: "Create Event", value: "createEvent", action: "Create a calendar event" },
          { name: "Delete Event", value: "deleteEvent", action: "Delete a calendar event" },
          { name: "Get Calendar", value: "getCalendar", action: "Get one calendar" },
          { name: "List Calendars", value: "listCalendars", action: "List google or outlook calendars" },
          { name: "List Events", value: "listEvents", action: "List events of a calendar" },
          { name: "RSVP Event", value: "rsvpEvent", action: "Respond to an event invitation" },
          { name: "Update Event", value: "updateEvent", action: "Update a calendar event" },
        ],
        default: "listEvents",
      },
      { displayName: "Calendar ID", name: "calendarId", type: "string", default: "", required: true, description: 'ID of the calendar, from List Calendars; never a calendar display name', displayOptions: { show: { resource: ["calendar"], operation: ["getCalendar", "listEvents", "createEvent", "updateEvent", "deleteEvent", "rsvpEvent"] } } },
      { displayName: "Event ID", name: "eventId", type: "string", default: "", required: true, displayOptions: { show: { resource: ["calendar"], operation: ["updateEvent", "deleteEvent", "rsvpEvent"] } } },
      ...additionalOptions("calendar", ["listEvents"], [
        { displayName: "Start (ISO 8601)", name: "start", type: "string", default: "" },
        { displayName: "End (ISO 8601)", name: "end", type: "string", default: "" },
      ]),

      { displayName: "Title", name: "title", type: "string", default: "", required: true, displayOptions: show("calendar", "createEvent") },
      { displayName: "Start (ISO 8601)", name: "eventStart", type: "string", default: "", required: true, displayOptions: show("calendar", "createEvent") },
      { displayName: "End (ISO 8601)", name: "eventEnd", type: "string", default: "", required: true, displayOptions: show("calendar", "createEvent") },
      ...additionalOptions("calendar", ["createEvent"], eventFields("createEvent")),
      ...additionalOptions("calendar", ["updateEvent"], eventFields("updateEvent")),

      { displayName: "Response", name: "rsvpStatus", type: "options", options: [{ name: "Select a Response", value: "" }, { name: "Yes", value: "yes" }, { name: "Maybe", value: "maybe" }, { name: "No", value: "no" }], default: "", required: true, displayOptions: show("calendar", "rsvpEvent") },

      // ---- Post ----
      accountIdField("post"),
      {
        displayName: "Operation",
        name: "operation", required: true,
        type: "options",
        noDataExpression: true,
        displayOptions: show("post"),
        options: [
          { name: "Add Reaction", value: "addReaction", action: "React to a post" },
          { name: "Comment Post", value: "comment", action: "Comment on a post" },
          { name: "Create Post", value: "create", action: "Publish a post" },
          { name: "Get Post", value: "get", action: "Get one post" },
          { name: "List Comments", value: "listComments", action: 'List comments on a post' },
          ...operationOptions("post"),
        ],
        default: "create",
      },
      { displayName: "Post ID", name: "postId", type: "string", default: "", required: true, displayOptions: { show: { resource: ["post"], operation: ["get", "comment", "listComments", "addReaction"] } } },
      ...additionalOptions("post", ["create"], [
        { displayName: "Text", name: "text", type: "string", default: "", typeOptions: { rows: 4 }, description: "Leave empty to repost using Quoted Post ID" },
      ]),
      { displayName: "Text", name: "text", type: "string", default: "", required: true, typeOptions: { rows: 4 }, displayOptions: show("post", "comment") },
      { displayName: "Reaction", name: "reaction", type: "options", options: [
        ...["angry", "care", "haha", "like", "love", "sad", "wow"].map(reaction => ({ name: "Facebook " + reaction, value: "facebook_" + reaction })),
        { name: "Celebrate", value: "celebrate" }, { name: "Funny", value: "funny" }, { name: "Insightful", value: "insightful" }, { name: "Like", value: "like" }, { name: "Love", value: "love" }, { name: "Support", value: "support" }], required: true, default: "like", displayOptions: show("post", "addReaction") },

      ...RESOURCES.flatMap(({ value, initial }): INodeProperties[] => [
        ...(needsAccount(value) ? [accountIdField(value)] : []),
        {
          displayName: "Operation", name: "operation", type: "options", noDataExpression: true,
          required: true, displayOptions: show(value), default: initial,
          options: initial ? operationOptions(value) : [{ name: "Select an Operation", value: "" }, ...operationOptions(value)],
        },
      ]),
      ...additionalOptions("webhook", ["replayWebhookEvent"], [replayAll]),
      ...additionalOptions("webhook", ["createWebhookEndpoint"], [useKeyScope, allAccounts, signingSecrets]),
      ...additionalOptions("webhook", ["updateWebhookEndpoint"], [allAccounts, signingSecrets]),
      ...additionalOptions("webhook", ["listWebhookEndpoints"], [signingSecrets]),
      ...routeFields,

      // ---- Any Endpoint ----
      { displayName: "Method", name: "anyMethod", type: "options", options: ["GET", "POST", "PATCH", "PUT", "DELETE"].map((m) => ({ name: m, value: m })), required: true, default: "GET", displayOptions: show("anyEndpoint") },
      { displayName: "Path", name: "anyPath", type: "string", default: "", required: true, placeholder: "/{account_id}/linkedin/recruiter/applicants/{applicant_id}", description: "Path relative to the API base https://api.unipile.com/v2, including any {account_id}. Use Search/Get Endpoint on the Unipile MCP, or the developer docs, to find it.", displayOptions: show("anyEndpoint") },
      ...additionalOptions("anyEndpoint", [], [
        parameterRows("Query", "queryRows"), parameterRows("Body", "bodyRows"), signingSecrets,
      ]),

    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const legacy = this.getNode().typeVersion === 1;
    const output: INodeExecutionData[] = [];
    const resource = this.getNodeParameter("resource", 0) as string;
    const operation = resource === "anyEndpoint" ? "" : this.getNodeParameter("operation", 0);

    const addresses = (value: string) => value.split(",").map((e) => e.trim()).filter(Boolean).map((email) => ({ email }));
    const matches = (entry: { resource: string; operation: string }) => entry.resource === resource && entry.operation === operation;
    const route = ROUTES.find(matches);
    const spec = route ?? EXTENSIONS.find(matches);

    for (let index = 0; index < items.length; index++) {
      try {
        let result: unknown;
        const selected = legacy && resource !== "webhook" ? {} : this.getNodeParameter("additionalOptions", index, {});
        const options: IDataObject = isCollection(selected) ? selected : {};
        // Workflows saved before the collection was introduced use top-level parameters.
        const str = (name: string, item: number) => String(this.getNodeParameter(name, item, "") ?? "").trim();
        const optional = (name: string) => legacy ? str(name, index) : String(options[name] ?? "").trim();
        const limit = () => legacy ? this.getNodeParameter("limit", index, 50) : options.limit ?? 50;

        const scoped = needsAccount(resource);
        const accountId = scoped ? str("accountId", index) : "";
        if (scoped && (!accountId || accountId === "." || accountId === "..")) throw new Error("Provide a valid account ID");

        const { query, body: additional } = parameters(this, index, spec, options);

        const filters = () => legacy ? parseJson.call(this, this.getNodeParameter("filters", index, "{}"), "Additional Filters") : readRows(options.filterRows);
        const keywords = () => compact({ keywords: optional("keywords") });

        if (route) {
          const path = requestPath(this, index, route);
          if (route.operation === "getChatPicture") {
            const image = await unipileMethod.call(this, route.method, accountId, path, undefined, undefined, "arraybuffer");
            const data = await this.helpers.prepareBinaryData(image);
            output.push({ json: {}, binary: { data }, pairedItem: { item: index } });
            continue;
          }

          const body = route.body ? additional : undefined;
          result = scoped
            ? await unipileMethod.call(this, route.method, accountId, path, body, query)
            : await unipileControlPlane.call(this, route.method, path, body, query);
          if (result === "" || result == null) result = {};
        } else if (resource === "account") {
          if (operation === "list") result = await unipileControlPlane.call(this, "GET", "/accounts", undefined, query);
          else if (operation === "get") result = await unipileControlPlane.call(this, "GET", `/accounts/${encodeURIComponent(str("getAccountId", index))}`);
          else throw new Error(`Unsupported operation: ${operation}`);
        } else if (resource === "linkedinClassic") {
          if (operation === "getProfile") result = await unipileMethod.call(this, "GET", accountId, `/users/${encodeURIComponent(str("userId", index))}`);
          else if (operation === "searchPeople") result = await unipileMethod.call(this, "POST", accountId, "/linkedin/search/people", { ...keywords(), ...filters() });
          else if (operation === "searchCompanies") result = await unipileMethod.call(this, "POST", accountId, "/linkedin/search/companies", { ...keywords(), ...filters() });
          else if (operation === "searchJobs") result = await unipileMethod.call(this, "POST", accountId, "/linkedin/search/jobs", { ...keywords(), ...filters() }, query);
          else if (operation === "searchPosts") result = await unipileMethod.call(this, "POST", accountId, "/linkedin/search/posts", { ...keywords(), ...filters() });
          else if (operation === "getSearchParameters") result = await unipileMethod.call(this, "GET", accountId, "/linkedin/search/parameters", undefined, compact({ ...query, type: str("parameterType", index), keywords: optional("parameterQuery") }));
          else if (operation === "getCompanyProfile") result = await unipileMethod.call(this, "GET", accountId, `/linkedin/company/${encodeURIComponent(str("companyId", index))}`);
          else if (operation === "sendInvitation") result = await unipileMethod.call(this, "POST", accountId, "/users/me/relation-requests", compact({ ...additional, user_id: str("inviteUserId", index), message: optional("inviteMessage") }));
          else if (operation === "listInvitations") result = await unipileMethod.call(this, "GET", accountId, "/users/me/relation-requests", undefined, { type: optional("invitationType") || "received" });
          else if (operation === "acceptInvitation") result = await unipileMethod.call(this, "POST", accountId, `/users/me/relation-requests/${encodeURIComponent(str("requestId", index))}/accept`);
          else if (operation === "listRelations") result = await unipileMethod.call(this, "GET", accountId, `/users/${encodeURIComponent(optional("relationsUserId") || "me")}/relations`);
          else if (operation === "getInmailCredits") result = await unipileMethod.call(this, "GET", accountId, "/linkedin/inmail-credits");
          else if (operation === "listContracts") result = await unipileMethod.call(this, "GET", accountId, "/linkedin/contracts");
          else throw new Error(`Unsupported operation: ${operation}`);
        } else if (resource === "linkedinSalesNavigator") {
          if (operation === "searchPeople") result = await unipileMethod.call(this, "POST", accountId, "/linkedin/sales-navigator/search/people", { ...keywords(), ...filters() }, query);
          else if (operation === "searchFromUrl") result = await unipileMethod.call(this, "POST", accountId, "/linkedin/sales-navigator/search", { url: str("searchUrl", index) }, query);
          else if (operation === "getSearchParameters") result = await unipileMethod.call(this, "GET", accountId, "/linkedin/sales-navigator/search/parameters", undefined, compact({ ...query, type: str("parameterType", index), keywords: optional("parameterQuery") }));
          else throw new Error(`Unsupported operation: ${operation}`);
        } else if (resource === "linkedinRecruiter") {
          if (operation === "searchPeople") result = await unipileMethod.call(this, "POST", accountId, "/linkedin/recruiter/search/people", { ...keywords(), ...filters() });
          else if (operation === "searchFromUrl") result = await unipileMethod.call(this, "POST", accountId, "/linkedin/recruiter/search", { url: str("searchUrl", index) });
          else if (operation === "getSearchParameters") result = await unipileMethod.call(this, "POST", accountId, "/linkedin/recruiter/search/parameters", compact({ source: "SEARCH", ...additional, type: str("parameterType", index), keywords: optional("parameterQuery") }), query);
          else throw new Error(`Unsupported operation: ${operation}`);
        } else if (resource === "messaging") {
          if (operation === "listChats") result = await unipileMethod.call(this, "GET", accountId, "/chats", undefined, { limit: limit() });
          else if (operation === "getChat") result = await unipileMethod.call(this, "GET", accountId, `/chats/${encodeURIComponent(str("chatId", index))}`);
          else if (operation === "listMessages") result = await unipileMethod.call(this, "GET", accountId, `/chats/${encodeURIComponent(str("chatId", index))}/messages`);
          else if (operation === "sendMessage") result = await unipileMethod.call(this, "POST", accountId, `/chats/${encodeURIComponent(str("chatId", index))}/messages/send`, { ...additional, text: optional("text") });
          else if (operation === "startChat") {
            result = await unipileMethod.call(this, "POST", accountId, "/chats/send", {
              ...additional,
              users_ids: recipients(str("usersIds", index)),
              text: optional("text"),
            });
          } else if (operation === "forwardMessage") result = await unipileMethod.call(this, "POST", accountId, `/chats/${encodeURIComponent(str("chatId", index))}/messages/${encodeURIComponent(str("messageId", index))}/forward`, { chat_id: str("targetChatId", index) });
          else if (operation === "addReaction") result = await unipileMethod.call(this, "POST", accountId, `/chats/${encodeURIComponent(str("chatId", index))}/messages/${encodeURIComponent(str("messageId", index))}/reactions`, { reaction: str("reaction", index) });
          else throw new Error(`Unsupported operation: ${operation}`);
        } else if (resource === "email") {
          if (operation === "list") result = await unipileMethod.call(this, "GET", accountId, "/emails", undefined, { limit: limit() });
          else if (operation === "listFolderEmails") result = await unipileMethod.call(this, "GET", accountId, `/folders/${encodeURIComponent(str("folderId", index))}/emails`, undefined, { limit: limit() });
          else if (operation === "listFolders") result = await unipileMethod.call(this, "GET", accountId, "/folders");
          else if (operation === "get") result = await unipileMethod.call(this, "GET", accountId, `/emails/${encodeURIComponent(str("emailId", index))}`);
          else if (operation === "markRead") result = await unipileMethod.call(this, "POST", accountId, `/emails/${encodeURIComponent(str("emailId", index))}/read`);
          else if (operation === "markUnread") result = await unipileMethod.call(this, "POST", accountId, `/emails/${encodeURIComponent(str("emailId", index))}/unread`);
          else if (operation === "send") result = await unipileMethod.call(this, "POST", accountId, "/emails/send", compact({ ...additional, to: addresses(str("to", index)), cc: addresses(optional("cc")), bcc: addresses(optional("bcc")), subject: optional("subject"), plain_text: optional("plainText"), html: optional("html"), reply_to_message_id: optional("replyToMessageId") }));
          else throw new Error(`Unsupported operation: ${operation}`);
        } else if (resource === "calendar") {
          if (operation === "listCalendars") result = await unipileMethod.call(this, "GET", accountId, "/calendars");
          else if (operation === "getCalendar") result = await unipileMethod.call(this, "GET", accountId, `/calendars/${encodeURIComponent(str("calendarId", index))}`);
          else if (operation === "listEvents") result = await unipileMethod.call(this, "GET", accountId, `/calendars/${encodeURIComponent(str("calendarId", index))}/events`, undefined, compact({ start: optional("start"), end: optional("end") }));
          else if (operation === "createEvent" || operation === "updateEvent") {
            const path = `/calendars/${encodeURIComponent(str("calendarId", index))}/events`;
            const fields: IDataObject = legacy
              ? parseJson.call(this, this.getNodeParameter("eventFields", index, "{}"), "Fields")
              : {};
            if (!legacy) {
              for (const field of eventFields(operation)) {
                if (Object.hasOwn(options, field.name)) fields[field.name] = options[field.name];
              }
            }
            if (typeof fields.attendees === "string") fields.attendees = addresses(fields.attendees);
            if (typeof fields.recurrence === "string") {
              fields.recurrence = fields.recurrence.split(/\r?\n/).map(rule => rule.trim()).filter(Boolean);
            }
            if (operation === "createEvent") {
              const body = normalizeEventTimes({
                title: str("title", index),
                start: str("eventStart", index),
                end: str("eventEnd", index),
                attendees: addresses(optional("attendees")),
                ...fields,
              });
              result = await unipileMethod.call(this, "POST", accountId, path, body);
            } else {
              if (!Object.keys(fields).length) throw new Error("Select at least one event field to update");
              const eventId = encodeURIComponent(str("eventId", index));
              result = await unipileMethod.call(this, "PATCH", accountId, `${path}/${eventId}`, normalizeEventTimes({ ...fields }));
            }
          } else if (operation === "deleteEvent") result = await unipileMethod.call(this, "DELETE", accountId, `/calendars/${encodeURIComponent(str("calendarId", index))}/events/${encodeURIComponent(str("eventId", index))}`);
          else if (operation === "rsvpEvent") {
            const status = str("rsvpStatus", index);
            if (status !== "yes" && status !== "maybe" && status !== "no") {
              throw new Error("Select an RSVP response (Yes, Maybe or No)");
            }

            result = await unipileMethod.call(this, "POST", accountId, `/calendars/${encodeURIComponent(str("calendarId", index))}/events/${encodeURIComponent(str("eventId", index))}/rsvp`, { status });
          } else throw new Error(`Unsupported operation: ${operation}`);
        } else if (resource === "post") {
          if (operation === "create") {
            const text = optional("text");
            const quoted = additional.quoted_post_id;
            if (!text && (typeof quoted !== "string" || !quoted.trim())) {
              throw new Error("Provide text or a Quoted Post ID");
            }
            result = await unipileMethod.call(this, "POST", accountId, "/posts", { ...additional, text });
          } else if (operation === "get") result = await unipileMethod.call(this, "GET", accountId, `/posts/${encodeURIComponent(str("postId", index))}`);
          else if (operation === "comment") result = await unipileMethod.call(this, "POST", accountId, `/posts/${encodeURIComponent(str("postId", index))}/comments`, { ...additional, text: str("text", index) });
          else if (operation === "listComments") result = await unipileMethod.call(this, "GET", accountId, `/posts/${encodeURIComponent(str("postId", index))}/comments`);
          else if (operation === "addReaction") result = await unipileMethod.call(this, "POST", accountId, `/posts/${encodeURIComponent(str("postId", index))}/reactions`, { ...additional, reaction: str("reaction", index) });
          else throw new Error(`Unsupported operation: ${operation}`);
        } else if (resource === "anyEndpoint") {
          result = await unipileAnyEndpoint.call(
            this,
            this.getNodeParameter("anyMethod", index, "GET") as any,
            str("anyPath", index),
            legacy ? parseJson.call(this, this.getNodeParameter("anyBody", index, "{}"), "Body") : readRows(options.bodyRows),
            legacy ? parseJson.call(this, this.getNodeParameter("anyQuery", index, "{}"), "Query") : readRows(options.queryRows),
          );
        } else {
          throw new Error(`Unsupported resource: ${resource}`);
        }

        // Any Endpoint can also return the v2 webhook endpoint models.
        const rawEndpoint = resource === "anyEndpoint" && result && typeof result === "object" && "object" in result &&
          (result.object === "WebhookEndpoint" || result.object === "WebhookEndpoints");
        if ((rawEndpoint || (route && WEBHOOK_OUTPUTS.includes(route.operation))) &&
            (legacy && resource === "anyEndpoint" ? this.getNodeParameter("includeSigningSecrets", index, false) : options.includeSigningSecrets) !== true) {
          result = withoutSigningSecrets(result);
        }

        if (Array.isArray(result)) for (const entry of result as IDataObject[]) output.push({ json: entry, pairedItem: { item: index } });
        else output.push({ json: result as IDataObject, pairedItem: { item: index } });
      } catch (error) {
        if (this.continueOnFail()) {
          output.push({ json: { error: (error as Error).message }, pairedItem: { item: index } });
          continue;
        }
        throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: index });
      }
    }
    return [output];
  }
}
