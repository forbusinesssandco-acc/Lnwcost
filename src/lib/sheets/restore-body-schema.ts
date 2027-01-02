import { z } from "zod";

const cell = z.string().max(10_000);
const row = z.record(z.string().max(80), cell);

export const restoreSnapshotSchema = z.object({
  driveByDocId: z.record(z.string().max(300), z.string().regex(/^[a-zA-Z0-9_-]{10,128}$/)).optional(),
  docIds: z.array(z.string().min(1).max(300)).max(100),
  tabs: z
    .record(z.string().max(80), z.array(row).max(5_000))
    .refine((tabs) => Object.keys(tabs).length <= 40, "too many tabs"),
  purchaseFolderIds: z.array(z.string().max(128)).max(100).default([]),
});

export const restoreBodySchema = z.object({
  spreadsheetId: z.string().min(20).max(200),
  snapshot: restoreSnapshotSchema,
  driveFileIds: z.array(z.string().regex(/^[a-zA-Z0-9_-]{10,128}$/)).max(100).optional(),
  trashId: z.string().uuid().optional(),
});

export const RESTORE_BODY_MAX_BYTES = 1_500_000;
