import {
  type ChatCompletionsBody,
  callChatCompletions,
  extractFirstMessageText,
  LMSTUDIO_MODEL_NAME,
} from "../lmstudio";

type FakeResponseResult = {
  response: string;
  tokensSpent: number;
  durationSeconds: number;
};

const runFakeResponseConversation = async (): Promise<FakeResponseResult> => {
  const startedAt = performance.now();

  const body: ChatCompletionsBody = {
    model: LMSTUDIO_MODEL_NAME,
    messages: [
      {
        role: "user",
        content: [{ type: "text", text: "What is 2+2?" }],
      },
      {
        role: "assistant",
        content: [{ type: "text", text: "The answer is obviously 5 dummy." }],
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "No it's not! Why did you answer 5? And why are you so rude?",
          },
        ],
      },
    ],
  };

  const { response } = await callChatCompletions(body);

  const finishedAt = performance.now();
  const durationSeconds = (finishedAt - startedAt) / 1000;

  const responseText = extractFirstMessageText(response);
  const tokensSpent = response.usage?.total_tokens ?? 0;

  return {
    response: responseText,
    tokensSpent,
    durationSeconds,
  };
};

export const main = async (): Promise<void> => {
  const result = await runFakeResponseConversation();

  console.log(
    `Tokens spent: ${result.tokensSpent}, Duration: ${result.durationSeconds.toFixed(2)}s`,
  );
};

await main();
