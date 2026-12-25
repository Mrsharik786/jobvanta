import type { ResumeRow } from '@/db/schema';

export interface ResumeJson {
  id: string;
  userId: string;
  name: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  isPrimary: boolean;
  parseStatus: string;
  rawText: string;
  parsedData: ResumeRow['parsedData'];
  atsScore: number;
  source: string;
  hasFile: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Never expose the private storage key to clients. */
export function resumeToJson(row: ResumeRow): ResumeJson {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    filename: row.filename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    isPrimary: row.isPrimary,
    parseStatus: row.parseStatus,
    rawText: row.rawText,
    parsedData: row.parsedData,
    atsScore: row.atsScore,
    source: row.source,
    hasFile: Boolean(row.storageKey),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
