export function issuedDocCancelDriveFileIds(
  mainDriveFileId: string,
  attachments: ReadonlyArray<{ driveFileId: string }> = [],
): string[] {
  return [
    ...new Set(
      [mainDriveFileId, ...attachments.map((file) => file.driveFileId)].filter(Boolean),
    ),
  ];
}