import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { fileExists, isVideoFile, validateDirectory } from "../common";

const execFileAsync = promisify(execFile);

const printUsage = (): void => {
  console.error("Usage: bun src/compress.ts [FOLDER_NAME]");
};

const main = async (): Promise<void> => {
  const [, , folderArg] = process.argv;

  if (!folderArg) {
    console.error("Error: Missing FOLDER_NAME argument.");
    printUsage();
    process.exit(1);
  }

  const absoluteFolder = await validateDirectory(folderArg, printUsage);

  const entries = await fs.readdir(absoluteFolder, { withFileTypes: true });

  const videoFiles = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => {
      const fullPath = path.join(absoluteFolder, name);
      if (!isVideoFile(fullPath)) {
        return false;
      }

      const ext = path.extname(name);
      const baseName = path.basename(name, ext);

      if (baseName.endsWith(".compressed")) {
        return false;
      }

      return true;
    });

  if (videoFiles.length === 0) {
    console.log("No video files found to compress.");
    return;
  }

  console.log(
    `Found ${videoFiles.length} video file(s) to consider for compression.`,
  );

  let compressedCount = 0;
  let skippedCount = 0;
  const failures: Array<{ file: string; error: unknown }> = [];

  for (const fileName of videoFiles) {
    const inputPath = path.join(absoluteFolder, fileName);
    const ext = path.extname(fileName);
    const baseName = path.basename(fileName, ext);
    const outputPath = path.join(
      absoluteFolder,
      `${baseName}.compressed${ext}`,
    );

    const alreadyCompressed = await fileExists(outputPath);

    if (alreadyCompressed) {
      console.log(
        `Skipping "${fileName}" because "${path.basename(outputPath)}" already exists.`,
      );
      skippedCount += 1;
      continue;
    }

    console.log(
      `Compressing "${fileName}" -> "${path.basename(outputPath)}"...`,
    );

    const ffmpegArgs = [
      "-y",
      "-i",
      inputPath,
      "-vf",
      "scale='min(2560,iw)':-2",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "26",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      outputPath,
    ];

    try {
      await execFileAsync("ffmpeg", ffmpegArgs);
      console.log(`  -> Compression completed for "${fileName}".`);
      compressedCount += 1;
    } catch (error) {
      failures.push({ file: fileName, error });
      console.error(
        `  !! Failed to compress "${fileName}". Ensure ffmpeg is installed and the file is a supported video. ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  console.log("");
  console.log(
    `Done. Compressed: ${compressedCount}, skipped: ${skippedCount}, failures: ${failures.length}.`,
  );

  if (failures.length > 0) {
    console.log("Failures:");
    for (const { file, error } of failures) {
      console.log(
        `- ${file}: ${
          error instanceof Error ? error.message : JSON.stringify(error)
        }`,
      );
    }
    process.exitCode = 1;
  }
};

await main();
