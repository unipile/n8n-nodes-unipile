import type { IDataObject, IExecuteFunctions, INodeProperties } from "n8n-workflow";
import { EXTENSIONS, ROUTES, type Field, type Parameters, type Route } from "./routes";

export const RESOURCES = [
  { name: "Authentication", value: "auth", initial: "createAuthLink" },
  { name: "Community", value: "community", initial: "getCommunity" },
  { name: "Facebook", value: "facebook", initial: "performFacebookPeopleSearch" },
  { name: "Group", value: "group", initial: "getGroup" },
  { name: "Instagram", value: "instagram", initial: "searchInstagramUsers" },
  { name: "Outlook Category", value: "outlookCategory", initial: "getEmailCategories" },
  { name: "Scope", value: "scope", initial: "" },
  { name: "Social Event", value: "socialEvent", initial: "getEvent" },
  { name: "User", value: "user", initial: "getUserPresence" },
  { name: "Webhook", value: "webhook", initial: "listWebhookEndpoints" },
  { name: "WhatsApp Channel", value: "whatsappChannel", initial: "getWhatsappChannelsList" },
];

export function needsAccount(resource: string) {
  return !["account", "auth", "scope", "webhook", "anyEndpoint"].includes(resource);
}

export function operationOptions(resource: string) {
  return ROUTES.filter(route => route.resource === resource).map(({ label, operation, method, path }) => ({
    name: label, value: operation, action: label, description: method + " " + path,
  }));
}

const PROFILE_DAYS = [14, 28, 90, 365];

const hints: Record<string, string> = {
  reply_to_provider_id: "Original email ID returned by the provider. Takes precedence over Reply To Message ID.",
  users_ids: "One provider ID for a direct chat, or comma-separated IDs for a group",
  disappearing_messages_timer: "Retention in seconds, or off to disable. Available values depend on the provider.",
  muted_until: "JSON date string or boolean",
  chat_id: "Existing group chat to link. Leave empty when creating a new chat by name.",
  date_range: "Number of days to include",
  quoted_post_id: "Leave Text empty to repost this post without a comment",
  account_ids: "Nonempty JSON array of account IDs. To include every account, use All Accounts instead.",
  spotlights: "JSON array of Recruiter spotlight filters supported by this talent pool",
  cursor: "Pagination token from the previous response",
  attachments: "JSON array of v2 attachments. Use content, filename and content_type for files. Supported messages also accept send_mode and metadata.waveform.",
  config: "Provider configuration as JSON. Auth links accept provider keys including facebook and google_messages.",
  device_session: "Google Messages session as JSON. Use a protected expression.",
  allow_country_fallback: "Whether the proxy may use a different country when the requested country is unavailable",
  trigger_events: "Array of webhook event names, for example [\"email.update\"]",
  providers: 'A JSON string such as "*" or an array of provider names',
  revoke_mcp_access: "Whether to revoke MCP access for users assigned to this scope when deleting it",
  expected_account_ids: "JSON array of current account IDs for the concurrency check",
  credential: "Secret for the selected checkpoint option. Use a protected expression.",
  credentials: "Provider credentials as JSON. Use a protected expression and avoid storing secrets in workflows.",
};

const specifics: Record<string, string> = {
  startChat: "LinkedIn recruiter options include linkedin.recruiter.email",
  startChatFromInbox: "LinkedIn recruiter options include linkedin.recruiter.email",
  sendMessage: "WhatsApp options include whatsapp.album and whatsapp.interactive",
  sendInvitation: "Use linkedin.user_email when LinkedIn requests an email address",
  create: "Supports linkedin.document_title and instagram.is_ai_generated",
  createStory: "Use whatsapp.recipients for WhatsApp stories",
  unblockUser: "LinkedIn requires linkedin.password. Use a protected expression.",
};

function title(name: string) {
  if (name === "q") return "Search Query";
  if (name === "users_ids") return "Recipient Provider User ID(s)";
  return name.split("_").map(word => ["id", "ids", "url", "uri", "html", "mcp"].includes(word)
    ? word.toUpperCase().replace("IDS", "IDs")
    : word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

function property(name: string, field: Field, operation: string): INodeProperties {
  const base = {
    name,
    displayName: title(name),
    description: name === "specifics" ? specifics[operation] : hints[name],
  };
  if (name === "date_range") {
    return { ...base, type: "options", default: 90, options: PROFILE_DAYS.map(value => ({ name: value + " days", value })) };
  }
  if (Array.isArray(field)) {
    const options = field.map(value => ({ name: value, value }));
    return { ...base, type: "options", default: "", options: [{ name: "Select a Value", value: "" }, ...options] };
  }
  if (field === "boolean") return { ...base, type: "boolean", default: false };
  if (field === "number") return { ...base, type: "number", default: name === "limit" ? 10 : 0 };
  if (field === "json" || field === "array" || field === "secretJson") {
    const secret = field === "secretJson";
    return {
      ...base,
      displayName: base.displayName + (field === "array" ? " (JSON Array)" : " (JSON)"),
      type: secret ? "string" : "json",
      default: "",
      typeOptions: secret ? { password: true } : {},
    };
  }
  return { ...base, type: "string", default: "", typeOptions: { password: field === "secret" } };
}

function fields(spec: Parameters | Route): INodeProperties[] {
  const { resource, operation, required = [] } = spec;
  const displayOptions = { show: { resource: [resource], operation: [operation] } };
  const result: INodeProperties[] = [];
  if ("path" in spec) {
    for (const [, name] of spec.path.matchAll(/\{(\w+)\}/g)) {
      result.push({ displayName: title(name), name: "path_" + name, type: "string", default: "", required: true, displayOptions });
    }
  }

  const options: INodeProperties[] = [];
  for (const [name, field] of Object.entries({ ...spec.query, ...spec.body })) {
    const input = property(name, field, operation);
    if (required.includes(name) && name !== "text") {
      // A required boolean changes state (pin, star or admin). Require an explicit choice.
      const control = field === "boolean" ? property(name, ["true", "false"], operation) : input;
      result.push({ ...control, name: "input_" + name, required: true, displayOptions });
    } else {
      options.push(input);
    }
  }
  if (options.length) {
    result.push({
      displayName: "Additional Fields",
      name: "fields_" + operation,
      type: "collection",
      default: {},
      placeholder: "Add Field",
      options,
      displayOptions,
    });
  }
  return result;
}

export const WEBHOOK_OUTPUTS = ["createWebhookEndpoint", "updateWebhookEndpoint", "listWebhookEndpoints"];

const signingSecrets: INodeProperties = {
  displayName: "Include Webhook Signing Secrets", name: "includeSigningSecrets", type: "boolean", default: false,
  noDataExpression: true,
  description: "Whether to expose webhook signing secrets to downstream nodes and execution history",
};

export const webhookFields: INodeProperties[] = [
  {
    displayName: "Replay to All Eligible Endpoints", name: "replayAll", type: "boolean", default: false,
    noDataExpression: true,
    description: "Whether to replay to every matching application endpoint. Otherwise provide Endpoint ID in Additional Fields.",
    displayOptions: { show: { resource: ["webhook"], operation: ["replayWebhookEvent"] } },
  },
  {
    displayName: "Use API Key Scope", name: "useKeyScope", type: "boolean", default: false,
    noDataExpression: true,
    description: "Whether to use the key's own scope or the entire application for a service key. Otherwise provide Account Scope ID.",
    displayOptions: { show: { resource: ["webhook"], operation: ["createWebhookEndpoint"] } },
  },
  {
    displayName: "All Accounts", name: "allAccounts", type: "boolean", default: false,
    noDataExpression: true,
    description: "Whether to include all current and future accounts in this scope or application. Otherwise provide Account IDs on creation or omit on update to keep the selection.",
    displayOptions: { show: { resource: ["webhook"], operation: ["createWebhookEndpoint", "updateWebhookEndpoint"] } },
  },
  { ...signingSecrets, displayOptions: { show: { resource: ["webhook"], operation: WEBHOOK_OUTPUTS } } },
  { ...signingSecrets, displayOptions: { show: { resource: ["anyEndpoint"] } } },
];

export const routeFields = [...ROUTES, ...EXTENSIONS].flatMap(fields);

export function requestPath(context: IExecuteFunctions, index: number, route: Route) {
  return route.path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = String(context.getNodeParameter("path_" + name, index, "") ?? "").trim();
    if (!value || value === "." || value === "..") throw new Error("Provide a valid " + title(name));
    return encodeURIComponent(value);
  });
}

export function recipients(value: string) {
  const ids = value.split(",").map(id => id.trim()).filter(Boolean);
  if (!ids.length) throw new Error("Provide at least one recipient ID");
  return ids.length === 1 ? ids[0] : ids;
}

function readValue(name: string, field: Field, value: IDataObject[string]) {
  if (name === "date_range") {
    const days = Number(value);
    if (!PROFILE_DAYS.includes(days)) throw new Error("Select 14, 28, 90 or 365 days");
    return days;
  }
  if (field === "boolean") {
    if (value === "true" || value === true) return true;
    if (value === "false" || value === false) return false;
    throw new Error(title(name) + " must be true or false");
  }
  if (field === "recipients") return recipients(String(value));
  if (field === "timer" && /^\d+$/.test(String(value))) return Number(value);
  if (field === "array" || field === "json" || field === "secretJson") {
    let parsed: IDataObject[string] = value;
    if (typeof value === "string") {
      try {
        parsed = JSON.parse(value);
      } catch {
        throw new Error(title(name) + " must be valid JSON");
      }
    }
    if (field === "array" && !Array.isArray(parsed)) throw new Error(title(name) + " must be a JSON array");
    return parsed;
  }
  return value;
}

export function isCollection(value: unknown): value is IDataObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function applyWebhookTargets(
  context: IExecuteFunctions, index: number, operation: string, selected: IDataObject, query: IDataObject, body: IDataObject,
) {
  function requireTarget(name: string, value: unknown, toggle: string) {
    if (context.getNodeParameter(toggle, index, false) === true) {
      if (Object.hasOwn(selected, name)) throw new Error("Remove " + title(name) + " when using the broader target");
    } else if (typeof value !== "string" || !value.trim()) {
      throw new Error("Provide " + title(name) + " or explicitly select the broader target");
    }
  }

  if (operation === "replayWebhookEvent") {
    requireTarget("endpoint_id", query.endpoint_id, "replayAll");
    return;
  }
  if (operation === "createWebhookEndpoint") {
    requireTarget("account_scope_id", body.account_scope_id, "useKeyScope");
  } else if (operation !== "updateWebhookEndpoint") {
    return;
  }

  if (Object.hasOwn(selected, "expected_account_ids") && !Array.isArray(body.expected_account_ids)) {
    throw new Error("Provide the previously read Account IDs for the concurrency check");
  }

  const specified = Object.hasOwn(selected, "account_ids");
  if (context.getNodeParameter("allAccounts", index, false) === true) {
    if (specified) throw new Error("Remove Account IDs when selecting All Accounts");
    body.account_ids = [];
  } else if (specified || operation === "createWebhookEndpoint") {
    const ids = body.account_ids;
    if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== "string" || !id.trim())) {
      throw new Error("Provide a nonempty list of Account IDs or explicitly select All Accounts");
    }
  }
}

export function parameters(context: IExecuteFunctions, index: number, spec?: Parameters) {
  const query: IDataObject = {};
  const body: IDataObject = {};
  if (!spec) return { query, body };

  const { operation, required = [] } = spec;
  const optional = context.getNodeParameter("fields_" + operation, index, {});
  const selected: IDataObject = isCollection(optional) ? optional : {};

  function collect(target: IDataObject, fields: Record<string, Field> = {}) {
    for (const [name, field] of Object.entries(fields)) {
      const mandatory = required.includes(name);
      const value = mandatory && name === "text"
        ? selected.text ?? context.getNodeParameter("input_text", index, "")
        : mandatory ? context.getNodeParameter("input_" + name, index, "") : selected[name];
      // An omitted PATCH field keeps the old value. An explicit empty string clears it.
      const clearable = (operation === "updateUserProfile" && name === "bio") ||
        (operation === "updateCommunity" && name === "description");
      if (value === "" && (clearable || (mandatory && name === "text"))) {
        target[name] = "";
        continue;
      }
      if (value === undefined || value === null || (typeof value === "string" && !value.trim())) {
        if (mandatory) throw new Error("Provide " + title(name));
        continue;
      }
      target[name] = readValue(name, field, value);
    }
  }

  collect(query, spec.query);
  collect(body, spec.body);
  if (spec.resource === "webhook") applyWebhookTargets(context, index, operation, selected, query, body);
  if (spec.operation === "addCommunityChat" && Boolean(body.chat_id) === Boolean(body.name)) {
    throw new Error("Provide either an existing chat ID or a new chat name");
  }
  return { query, body };
}
