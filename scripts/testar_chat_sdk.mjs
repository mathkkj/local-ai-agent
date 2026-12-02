
import { generateText } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const ollama = createOpenAICompatible({
    name: "ollama",
    baseURL: "http://127.0.0.1:11434/v1",
    apiKey: "ollama"
});

async function main() {
    try {
        const resultado = await generateText({
            model: ollama.chatModel("qwen3.5:4b"),
            prompt: "Responda somente com a palavra: oi.",
            maxOutputTokens: 512,

            providerOptions: {
                ollama: {
                    reasoningEffort: "none"
                }
            }
        });

        console.log("\n=== RESULTADO DO SDK ===");
        console.log("Texto:", JSON.stringify(resultado.text));
        console.log("Tamanho:", resultado.text.length);
        console.log("Finalizacao:", resultado.finishReason);
        console.log("Uso de tokens:", resultado.usage);

    } catch (erro) {
        console.error("\n=== ERRO DO SDK ===");
        console.error(erro);
    }
}

main();
