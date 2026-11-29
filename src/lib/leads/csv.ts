import { leadInputSchema, type LeadInput } from "@/lib/leads/validation";

export type CsvLeadRow = {
  rowNumber: number;
  input: LeadInput;
};

export type CsvRowIssue = {
  rowNumber: number;
  message: string;
};

export type ParsedLeadCsv = {
  rows: CsvLeadRow[];
  issues: CsvRowIssue[];
  totalRows: number;
};

const FIELD_MAP: Record<string, keyof LeadInput> = {
  company: "companyName",
  companyname: "companyName",
  website: "website",
  email: "email",
  emailsourceurl: "emailSourceUrl",
  contactrole: "contactRole",
  emailtype: "emailType",
  contactname: "contactName",
  niche: "niche",
  city: "city",
  country: "country",
  address: "address",
  phone: "phone",
  notes: "notes",
};

function parseCsvRecords(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let insideQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (insideQuotes) {
      if (character === '"' && text[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') {
        insideQuotes = false;
      } else {
        value += character;
      }
      if (value.length > 4000) {
        throw new Error("A CSV cell is longer than 4,000 characters.");
      }
      continue;
    }

    if (character === '"' && value.length === 0) {
      insideQuotes = true;
    } else if (character === ",") {
      row.push(value);
      value = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(value);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      value = "";
    } else {
      value += character;
    }

    if (value.length > 4000) {
      throw new Error("A CSV cell is longer than 4,000 characters.");
    }
  }

  if (insideQuotes) {
    throw new Error("The CSV contains a quoted value that was not closed.");
  }

  row.push(value);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

function normalizeHeader(header: string) {
  return header
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");
}

export function parseLeadCsv(source: string): ParsedLeadCsv {
  const records = parseCsvRecords(source.replace(/^\uFEFF/, ""));
  if (records.length < 2) {
    throw new Error("Add a header row and at least one lead row to the CSV.");
  }
  if (records.length > 501) {
    throw new Error("Import up to 500 leads at a time.");
  }

  const headers = records[0].map(normalizeHeader);
  const companyColumn = headers.findIndex(
    (header) => FIELD_MAP[header] === "companyName",
  );
  if (companyColumn < 0) {
    throw new Error("The CSV needs a company or companyName column.");
  }

  const mappedColumns = headers.map((header, index) => ({
    index,
    field: FIELD_MAP[header],
  }));
  const rows: CsvLeadRow[] = [];
  const issues: CsvRowIssue[] = [];
  const dataRows = records.slice(1);

  dataRows.forEach((record, index) => {
    const rowNumber = index + 2;
    const sourceRow: Record<string, string> = {};
    for (const column of mappedColumns) {
      if (column.field) sourceRow[column.field] = record[column.index] ?? "";
    }

    const parsed = leadInputSchema.safeParse(sourceRow);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      issues.push({
        rowNumber,
        message: `${issue.path.join(" ") || "Row"}: ${issue.message}`,
      });
      return;
    }

    rows.push({ rowNumber, input: parsed.data });
  });

  return { rows, issues, totalRows: dataRows.length };
}
