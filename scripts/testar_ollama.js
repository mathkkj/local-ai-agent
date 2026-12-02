
const {
    obterModeloOllama
} = require("../src/llm/providers/ollama");

async function iniciar() {
    console.log("\nTestando Vercel AI SDK + Ollama...\n");

    const { generateText } = await import("ai");

    const modelo = await obterModeloOllama();

    const resposta = await generateText({
        model: modelo,
        prompt: "Responda exatamente: Ollama conectado pelo Vercel AI SDK.",
        temperature: 0,
        maxOutputTokens: 40
    });

    console.log("Modelo: qwen3.5:4b");
    console.log("Resposta:", resposta.text);
    console.log("\nIntegração funcionando!");
}

iniciar().catch(erro => {
    console.error("\nErro na integração:");
    console.error(erro.message);

    process.exitCode = 1;
});
