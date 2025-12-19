import { promises as fs } from "node:fs";
import path from "node:path";
import { fileExists } from "../common";
import { describeImageWithLmStudio } from "../lmstudio";

const printUsage = (): void => {
  console.error(
    "Usage: bun src/tools/generate-metadata-single.ts FILENAME [--force]",
  );
  console.error("");
  console.error("Arguments:");
  console.error("  FILENAME  Path to an image file");
  console.error("");
  console.error("Options:");
  console.error(
    "  --force   Regenerate metadata even if JSON file already exists",
  );
};

const processFile = async (filePath: string, force: boolean): Promise<void> => {
  const absolutePath = path.resolve(filePath);

  const exists = await fileExists(absolutePath);
  if (!exists) {
    console.error(`Error: File "${absolutePath}" does not exist.`);
    process.exit(1);
  }

  const baseName = path.basename(absolutePath, path.extname(absolutePath));
  const jsonPath = path.join(path.dirname(absolutePath), `${baseName}.json`);

  const jsonExists = await fileExists(jsonPath);

  if (jsonExists && !force) {
    console.log(`Skipping "${absolutePath}" (metadata JSON already exists).`);
    console.log(`Use --force to regenerate.`);
    return;
  }

  if (jsonExists && force) {
    console.log(
      `Regenerating metadata for "${absolutePath}" (--force specified).`,
    );
  }

  console.log(`Processing "${absolutePath}"...`);

  const result = await describeImageWithLmStudio(absolutePath);
  const metadata = {
    caption: result.caption,
    shortName: result.shortName,
    tokensSpent: result.tokensSpent,
    totalSecondsSpent: result.totalSecondsSpent,
  };

  await fs.writeFile(jsonPath, `${JSON.stringify(metadata, null, 2)}\n`, {
    encoding: "utf-8",
  });

  console.log(
    `  -> Wrote "${path.basename(jsonPath)}" (shortName: ${
      result.shortName
    }, tokens: ${
      result.tokensSpent
    }, seconds: ${result.totalSecondsSpent.toFixed(2)}).`,
  );
};

export const main = async (): Promise<void> => {
  const args = process.argv.slice(2);
  const forceIndex = args.indexOf("--force");
  const force = forceIndex !== -1;

  if (force) {
    args.splice(forceIndex, 1);
  }

  const [fileArg] = args;

  if (!fileArg) {
    console.error("Error: Missing FILENAME argument.");
    printUsage();
    process.exit(1);
  }

  await processFile(fileArg, force);
};

await main();
