import { promises as fs } from "node:fs";
import path from "node:path";

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".mkv", ".webm"]);

type MediaKind = "image" | "video";

const isImageFile = (filePath: string): boolean => {
  const ext = path.extname(filePath).toLowerCase();
  return IMAGE_EXTENSIONS.has(ext);
};

export const isVideoFile = (filePath: string): boolean => {
  const ext = path.extname(filePath).toLowerCase();
  return VIDEO_EXTENSIONS.has(ext);
};

const isMediaFile = (filePath: string): boolean =>
  isVideoFile(filePath) || isImageFile(filePath);

type MediaFile = {
  kind: MediaKind;
  path: string;
  filenameWithExtension: string;
  filenameWithoutExtension: string;
  extension: string;
};

export const listCandidateFiles = async (
  rootDirectoryPath: string,
): Promise<MediaFile[]> => {
  const [videos, images] = await Promise.all([
    listCandidateFilesInSubdirectory(path.join(rootDirectoryPath, "Videos")),
    listCandidateFilesInSubdirectory(path.join(rootDirectoryPath, "Images")),
  ]);

  return [...videos, ...images];
};

const listCandidateFilesInSubdirectory = async (
  subdirectoryPath: string,
): Promise<MediaFile[]> =>
  (await fs.readdir(subdirectoryPath, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && isMediaFile(entry.name))
    .map((entry) => ({
      kind: getMediaKind(entry.name),
      path: path.join(subdirectoryPath, entry.name),
      filenameWithExtension: entry.name,
      filenameWithoutExtension: path.basename(
        entry.name,
        path.extname(entry.name),
      ),
      extension: path.extname(entry.name),
    }))
    .filter(
      (entry) =>
        entry.filenameWithoutExtension.toLowerCase() !== ".ds_store" &&
        [".compressed", ".frame"].every(
          (ext) => !entry.filenameWithoutExtension.endsWith(ext),
        ),
    );

const getMediaKind = (filename: string): MediaKind => {
  if (isVideoFile(filename)) {
    return "video";
  }

  if (isImageFile(filename)) {
    return "image";
  }

  throw new Error(`Unknown media file extension: ${filename}`);
};
