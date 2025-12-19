import { promises as fs } from "node:fs";
import path from "node:path";

export const validateDirectory = async (
  folderPath: string,
  printUsage: () => void,
): Promise<string> => {
  const absoluteFolder = path.resolve(folderPath);

  try {
    const stats = await fs.stat(absoluteFolder);
    if (!stats.isDirectory()) {
      console.error(`Error: "${absoluteFolder}" is not a valid directory.`);
      printUsage();
      process.exit(1);
    }
  } catch {
    console.error(`Error: "${absoluteFolder}" is not a valid directory.`);
    printUsage();
    process.exit(1);
  }

  return absoluteFolder;
};
