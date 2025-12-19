import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const extractFirstFrameToImage = async (
  videoPath: string,
): Promise<string> => {
  const absoluteVideoPath = path.resolve(videoPath);
  const dir = path.dirname(absoluteVideoPath);
  const ext = path.extname(absoluteVideoPath);
  const baseName = path.basename(absoluteVideoPath, ext);
  const outputPath = path.join(dir, `${baseName}.frame.jpg`);

  const args = [
    "-y",
    "-i",
    absoluteVideoPath,
    "-frames:v",
    "1",
    "-q:v",
    "2",
    outputPath,
  ];

  try {
    await execFileAsync("ffmpeg", args);
  } catch (error) {
    throw new Error(
      `Failed to extract first frame with ffmpeg for "${absoluteVideoPath}". ` +
        "Ensure ffmpeg is installed and the file is a supported video. " +
        `Original error: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  try {
    await fs.access(outputPath);
  } catch {
    throw new Error(
      `ffmpeg completed but the frame image was not found at "${outputPath}".`,
    );
  }

  return outputPath;
};
