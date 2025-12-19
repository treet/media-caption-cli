import { promises as fs } from "node:fs";
import path from "node:path";
import { fileExists, listCandidateFiles } from "../common";
import { extractFirstFrameToImage } from "../ffmpeg";
import { describeImageWithLmStudio } from "../lmstudio";

const printUsage = (): void => {
  console.error(
    "Usage: bun src/tools/generate-metadata.ts FOLDER_NAME [MAX_FILES]",
  );
};

const processFolder = async (
  folderPath: string,
  maxFiles?: number,
): Promise<void> => {
  const absoluteFolder = path.resolve(folderPath);

  console.log(`Scanning folder: ${absoluteFolder}`);

  const mediaFiles = await listCandidateFiles(absoluteFolder);

  if (mediaFiles.length === 0) {
    console.log("No image or video files found to process.");
    return;
  }

  const filesToProcess = mediaFiles.slice(0, maxFiles);

  if (filesToProcess.length !== mediaFiles.length) {
    console.log(
      `Limiting processing to first ${filesToProcess.length} of ${mediaFiles.length} files.`,
    );
  }

  const errors: Array<{ path: string; error: unknown }> = [];

  for (const file of filesToProcess) {
    const jsonPath = path.join(
      path.dirname(file.path),
      `${file.filenameWithoutExtension}.json`,
    );

    const jsonExists = await fileExists(jsonPath);

    if (jsonExists) {
      console.log(`Skipping "${file.path}" (metadata JSON already exists).`);
      continue;
    }

    const mediaTypeLabel = file.kind === "video" ? "video" : "image";

    console.log(`Processing "${file.path}" (${mediaTypeLabel})...`);

    try {
      let imagePathForDescription = file.path;

      if (file.kind === "video") {
        const framePath = await extractFirstFrameToImage(file.path);
        imagePathForDescription = framePath;
        console.log(`  -> Extracted first frame to "${framePath}".`);
      }

      const result = await describeImageWithLmStudio(imagePathForDescription);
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
        `  -> Wrote "${path.basename(
          jsonPath,
        )}" (shortName: ${result.shortName}, tokens: ${
          result.tokensSpent
        }, seconds: ${result.totalSecondsSpent.toFixed(2)}).`,
      );
    } catch (error) {
      errors.push({ path: file.path, error });
      console.error(
        `  !! Failed to process "${file}": ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  if (errors.length > 0) {
    console.log("");
    console.log("Summary of failures:");
    for (const { path, error } of errors) {
      console.log(
        `- ${path}: ${
          error instanceof Error ? error.message : JSON.stringify(error)
        }`,
      );
    }
    process.exitCode = 1;
  } else {
    console.log("");
    console.log("All images processed successfully.");
  }
};

export const main = async (): Promise<void> => {
  const [, , folderArg, maxFilesArg] = process.argv;

  if (!folderArg) {
    console.error("Error: Missing FOLDER_NAME argument.");
    printUsage();
    process.exit(1);
  }

  let maxFiles: number | undefined;

  if (maxFilesArg !== undefined) {
    const parsed = Number.parseInt(maxFilesArg, 10);
    if (Number.isNaN(parsed) || parsed <= 0) {
      console.error(
        `Error: MAX_FILES must be a positive integer, got "${maxFilesArg}".`,
      );
      printUsage();
      process.exit(1);
    }
    maxFiles = parsed;
  }

  await processFolder(folderArg, maxFiles);
};

await main();
