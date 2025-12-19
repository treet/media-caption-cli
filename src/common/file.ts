import { promises as fs } from "node:fs";

export const fileExists = async (filePath: string): Promise<boolean> =>
  await fs
    .access(filePath)
    .then(() => true)
    .catch(() => false);
