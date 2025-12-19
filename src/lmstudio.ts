import { promises as fs } from "node:fs";
import path from "node:path";

type ImageDescriptionResult = {
  caption: string;
  shortName: string;
  tokensSpent: number;
  totalSecondsSpent: number;
};

const DEFAULT_PROMPT1 =
  "You are a social media expert that specializes in writing short, catchy, and viral image posts. " +
  "For the given image, create 10 suggestions for captions:\n\n" +
  "- a catchy, personable caption in some way (directly or indirectly) relates to the image (NOT a literal description of the image), max 2 sentences, no hashtags.\n" +
  "- avoid writing romantic, poetic, or overly flowery travel-style captions - keep descriptions straightforward and casual.\n" +
  "- vary the structure, length, and style of the captions to create variety and interest.\n";

const DEFAULT_PROMPT2 =
  "Great job! Now pick the best caption from the suggestions and return: \n\n" +
  "1) the caption\n" +
  "2) a short, unique, filename-friendly identifier for the image, suitable for use as part of a file name. " +
  "The identifier should be lowercase, use only letters, numbers, and hyphens, and be no longer than 40 characters. " +
  'Respond ONLY with a strict JSON object of the form: {"caption": "...", "shortName": "..."}. Do not include any other text before or after the JSON.';

const MIME_TYPE_BY_EXTENSION: Record<string, string> = {
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

const LMSTUDIO_CHAT_COMPLETIONS_URL =
  "http://localhost:1234/v1/chat/completions";

export const LMSTUDIO_MODEL_NAME = "qwen/qwen3-vl-30b";

const isLmStudioTracingEnabled = (): boolean => {
  const normalized = process.env.LMSTUDIO_TRACE?.toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

type LmStudioChatCompletionResponse = {
  choices: Array<{
    message: {
      role: string;
      content: string;
    };
  }>;
  usage: {
    total_tokens: number;
  };
};

const contentPartToTraceString = (
  content: ChatCompletionsContentPart,
): string => {
  if (content.type === "image_url") {
    return `<image_url: ${content.image_url?.url && content.image_url?.url.length > 100 ? `${content.image_url?.url.substring(0, 100)}...` : (content.image_url?.url ?? "<empty>")}>`;
  }

  return content.text ?? "";
};

export const callChatCompletions = async (
  body: ChatCompletionsBody,
  tracingContext?: TracingContext,
): Promise<{
  response: LmStudioChatCompletionResponse;
  tracingContext?: TracingContext;
}> => {
  const startedAt = performance.now();
  const response = await fetch(LMSTUDIO_CHAT_COMPLETIONS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    let errorText = "";
    try {
      errorText = await response.text();
    } catch {
      // ignore secondary error when reading error text
    }

    throw new Error(
      `LMStudio request failed with status ${response.status} ${response.statusText}${
        errorText ? `: ${errorText}` : ""
      }`,
    );
  }

  const data = (await response.json()) as LmStudioChatCompletionResponse;

  return {
    response: data,
    tracingContext: {
      conversation: [
        ...(tracingContext?.conversation ?? []),
        ...body.messages.flatMap((message) =>
          message.content.map((part) => ({
            role: message.role,
            content: contentPartToTraceString(part),
          })),
        ),
        ...data.choices.map((choice) => ({
          role: choice.message.role,
          content: choice.message.content,
        })),
      ],
      result: tracingContext?.result,
      duration: performance.now() - startedAt,
      tokens: data.usage?.total_tokens ?? 0,
    },
  };
};

export const extractFirstMessageText = (
  data: LmStudioChatCompletionResponse,
): string => {
  const firstChoice = data.choices?.[0];
  if (!firstChoice || !firstChoice.message) {
    throw new Error("LMStudio response missing choices[0].message");
  }

  const messageContent = firstChoice.message.content;
  const rawText = messageContent.trim();

  if (!rawText) {
    throw new Error("LMStudio response did not contain any text content");
  }

  return rawText;
};

type ChatCompletionsContentPart = {
  type: "text" | "image_url";
  text?: string;
  image_url?: { url: string };
};

export type ChatCompletionsBody = {
  model: string;
  messages: Array<{
    role: "user" | "assistant";
    content: Array<ChatCompletionsContentPart>;
  }>;
};

type TracingContext = {
  conversation: Array<{
    role: string;
    content: string;
  }>;
  result?: {
    generatedCaption: string;
    generatedShortName: string;
  };
  duration: number;
  tokens: number;
};

const dedupeConversation = (
  conversation: TracingContext["conversation"],
): TracingContext["conversation"] => {
  const seen = new Set<string>();
  const deduped: TracingContext["conversation"] = [];

  for (const entry of conversation) {
    const key = `${entry.role}:::${entry.content}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(entry);
  }

  return deduped;
};

export const describeImageWithLmStudio = async (
  imagePath: string,
  prompt: string = DEFAULT_PROMPT1,
): Promise<ImageDescriptionResult> => {
  const absolutePath = path.resolve(imagePath);
  const imageBuffer = await fs.readFile(absolutePath);
  const ext = path.extname(absolutePath).toLowerCase();

  const mimeType = MIME_TYPE_BY_EXTENSION[ext] ?? "image/jpeg";

  const base64 = imageBuffer.toString("base64");
  const dataUrl = `data:${mimeType};base64,${base64}`;

  const startedAt = performance.now();

  const firstBody: ChatCompletionsBody = {
    model: LMSTUDIO_MODEL_NAME,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: prompt,
          },
          {
            type: "image_url",
            image_url: {
              url: dataUrl,
            },
          },
        ],
      },
    ],
  };

  const { response: firstData, tracingContext: firstTracingContext } =
    await callChatCompletions(firstBody);

  const suggestionsText = extractFirstMessageText(firstData);
  const firstTokens = firstData.usage?.total_tokens ?? 0;

  const secondBody: ChatCompletionsBody = {
    model: LMSTUDIO_MODEL_NAME,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: prompt,
          },
          {
            type: "image_url",
            image_url: {
              url: dataUrl,
            },
          },
        ],
      },
      {
        role: "assistant",
        content: [{ type: "text", text: suggestionsText }],
      },
      {
        role: "user",
        content: [{ type: "text", text: DEFAULT_PROMPT2 }],
      },
    ],
  };

  const finishedAt = performance.now();
  const totalSecondsSpent = (finishedAt - startedAt) / 1000;

  const { response: secondData, tracingContext: secondTracingContext } =
    await callChatCompletions(secondBody, firstTracingContext);

  const rawText = extractFirstMessageText(secondData);

  let parsed: { caption?: string; shortName?: string } = {};
  try {
    parsed = JSON.parse(rawText) as { caption?: string; shortName?: string };
  } catch (error) {
    throw new Error(
      `Failed to parse LMStudio response as JSON. Expected {"caption": "...", "shortName": "..."}, got: ${rawText}. ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }

  const { caption, shortName } = parsed;

  if (!caption || !shortName) {
    throw new Error(
      `LMStudio JSON response missing required fields. Received: ${rawText}`,
    );
  }

  const secondTokens = secondData.usage?.total_tokens ?? 0;
  const tokensSpent = firstTokens + secondTokens;

  if (isLmStudioTracingEnabled()) {
    const finalTracingContext = {
      ...secondTracingContext,
      conversation: dedupeConversation(
        secondTracingContext?.conversation ?? [],
      ),
      result: {
        generatedCaption: caption,
        generatedShortName: shortName,
      },
    };

    console.log(JSON.stringify(finalTracingContext, null, 2));
  }

  return {
    caption,
    shortName,
    tokensSpent,
    totalSecondsSpent,
  };
};
