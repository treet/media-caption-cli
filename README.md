# AI media caption generator

## Requirements

- Bun installed
- LMStudio running locally, exposing an OpenAI-compatible endpoint at `http://localhost:1234/v1/chat/completions`
- A model available in LMStudio with the ID `qwen/qwen3-vl-30b`
- ffmpeg installed and available on your PATH (if compressing videos or generating metadata for videos)

## Usage

1. Install bun
1. Run `bun install`

### Generate metadata

```bash
bun tool:generate-metadata [FOLDER_NAME]
```

- **FOLDER_NAME**: path to a directory containing two sub-folders - `Videos` and `Images`.

The script will:

- Scan the image folder for image files with extensions: `.jpg`, `.jpeg`, `.png`, `.webp`.
- Scan the video folder for video files with extensions: `.mp4`, `.mov`, `.mkv`, `.webm`.
- For each image, send the image and a built-in prompt to LMStudio.
- For each video, extract the first frame to an image file named `[VIDEO_NAME].frame.jpg` next to the video, then send that frame image and a built-in prompt to LMStudio.
- Ask LMStudio to generate a short, catchy caption and a short, unique, filename-friendly identifier for the media.
- Write a JSON metadata file named `[FILENAME].json` next to each image or video, with the structure:

```json
{
  "caption": "Short catchy caption for the image",
  "shortName": "short-filename-identifier",
  "tokensSpent": 123,
  "totalSecondsSpent": 1.23
}
```

If the JSON file for an image or video already exists, that file is skipped on subsequent runs.

### Generate metadata for single image file

```bash
bun tool:generate-image-metadata [FILE_PATH]
```

Same as `generate-metadata`, but for a specific file.

### Compress

Compresses video files into more web-friendly sizes.

```bash
bun tool:compress [FOLDER]
```

The script will:

- Scan the folder for video files with extensions: `.mp4`, `.mov`, `.mkv`, `.webm`.
- For each video, generate a compressed version of the video in the same folder, with a `.compressed` added to the name.

### Fake response example

```bash
bun tool:fake-response-example
```
