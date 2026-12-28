import { jsonParse } from "n8n-workflow";
import type { IDataObject, INodeProperties } from "n8n-workflow";

export function textOption(displayName: string, name: string): INodeProperties {
  return { displayName, name, type: "string", default: "" };
}

export function choice(displayName: string, name: string, values: string[]): INodeProperties {
  return {
    displayName, name, type: "options", default: values[0],
    options: values.map(value => ({ name: value, value })),
  };
}

export function parameterRows(displayName: string, name: string, list = false): INodeProperties {
  return {
    displayName, name, type: "fixedCollection", default: {}, placeholder: "Add Parameter",
    typeOptions: { multipleValues: true },
    options: [{
      displayName: "Parameter", name: "parameters",
      values: [
        ...(list ? [] : [{ ...textOption("Name", "key"), required: true }]),
        choice("Type", "kind", ["string", "number", "boolean", "null", "string list", "object", "array"]),
        { ...textOption("Value", "value"), displayOptions: { show: { kind: ["string", "string list", "object", "array"] } } },
        { displayName: "Value", name: "numericValue", type: "number", default: 0, displayOptions: { show: { kind: ["number"] } } },
        { displayName: "Value", name: "booleanValue", type: "boolean", default: false, displayOptions: { show: { kind: ["boolean"] } } },
      ],
    }],
    description: "Use comma-separated values for string lists and expressions returning objects or arrays for nested values",
  };
}

function rows(input: unknown): IDataObject[] {
  if (input === undefined || (isCollection(input) && !Object.keys(input).length)) return [];
  if (!isCollection(input) || !Array.isArray(input.parameters)) throw new Error("Invalid parameter collection");
  return input.parameters.map((row: unknown) => {
    if (!isCollection(row)) throw new Error("Invalid parameter");
    return row;
  });
}

export function readRows(input: unknown): IDataObject {
  const result: IDataObject = {};
  for (const row of rows(input)) {
    const key = String(row.key ?? "").trim();
    if (!key || key in result) throw new Error("Provide a unique parameter name");
    result[key] = rowValue(row, key);
  }
  return result;
}

function rowValue(row: IDataObject, key: string) {
  let value = row.value;
  if ((row.kind === "object" || row.kind === "array") && typeof value === "string") {
    value = jsonParse<IDataObject[string]>(value, { errorMessage: key + " requires a valid " + row.kind });
  }
  const raw = String(value ?? "").trim();
  switch (row.kind) {
    case "string": return String(value ?? "");
    case "number":
      if (typeof row.numericValue !== "number" || !Number.isFinite(row.numericValue)) throw new Error(key + " must be a number");
      return row.numericValue;
    case "boolean":
      if (typeof row.booleanValue !== "boolean") throw new Error(key + " must be true or false");
      return row.booleanValue;
    case "null": return null;
    case "string list": return raw.split(",").map(item => item.trim()).filter(Boolean);
    case "object":
      if (!isCollection(value)) throw new Error(key + " requires an object expression");
      return value;
    case "array":
      if (!Array.isArray(value)) throw new Error(key + " requires an array expression");
      return value;
    default: throw new Error("Select a parameter type");
  }
}

export function isCollection(value: unknown): value is IDataObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function structuredInput(name: string, label: string, list: boolean, operation: string): INodeProperties {
  if (name === "tracking_options") {
    return {
      displayName: label, name, type: "collection", default: {}, placeholder: "Add Tracking Option",
      options: [
        { displayName: "Track Opens", name: "opens", type: "boolean", default: false },
        { displayName: "Track Clicks", name: "clicks", type: "boolean", default: false },
        textOption("Label", "label"), textOption("Custom Domain", "custom_domain"),
      ],
    };
  }
  if (name === "attachments") {
    const values: INodeProperties[] = [
      { ...textOption("File Name", "filename"), required: true },
      { ...textOption("MIME Type", "content_type"), required: true },
      { ...textOption("Base64 Content", "content"), required: true },
    ];
    if (["send", "createDraft", "updateDraft"].includes(operation)) values.push(textOption("Content ID", "content_id"));
    if (["startChat", "startChatFromInbox", "sendMessage", "sendWhatsappChannelMessage"].includes(operation)) {
      values.push(choice("Send Mode", "send_mode", ["", "file", "native", "sticker"]));
    }
    values.push(parameterRows("Metadata", "metadata"));
    return {
      displayName: label, name, type: "fixedCollection", default: {}, placeholder: "Add File",
      typeOptions: { multipleValues: true }, options: [{ displayName: "File", name: "files", values }],
    };
  }
  if (name === "muted_until") {
    return { ...textOption(label, name), description: "Enter true, false or an ISO timestamp" };
  }
  if (name === "providers") {
    return { ...textOption(label, name), description: "Comma-separated provider names or * for all providers" };
  }
  return parameterRows(label, name, list);
}

export function structuredValue(name: string, value: IDataObject, list: boolean) {
  if (name === "tracking_options") return value;
  if (name === "attachments") {
    if (!Array.isArray(value.files) || !value.files.length) throw new Error("Add at least one attachment");
    return value.files.map((file: unknown) => {
      if (!isCollection(file) || !file.content || !file.content_type || !file.filename) {
        throw new Error("Provide file name, MIME type and base64 content for every attachment");
      }
      const result: IDataObject = { filename: file.filename, content_type: file.content_type, content: file.content };
      if (file.content_id) result.content_id = file.content_id;
      if (file.send_mode) result.send_mode = file.send_mode;
      const metadata = readRows(file.metadata);
      if (Object.keys(metadata).length) result.metadata = metadata;
      return result;
    });
  }
  if (list) return rows(value).map(row => rowValue(row, name));
  return readRows(value);
}
