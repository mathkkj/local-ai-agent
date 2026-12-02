require("dotenv").config();

let provedorGroq = null;

// carrega o provedor groq uma unica vez
async function obterProvedorGroq() {
    if (provedorGroq) {
        return provedorGroq;
    }

    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
        throw new Error(
            "GROQ_API_KEY nao encontrada no arquivo .env."
        );
    }

    const { createOpenAICompatible } = await import(
        "@ai-sdk/openai-compatible"
    );

    provedorGroq = createOpenAICompatible({
        name: "groq",

        baseURL: "https://api.groq.com/openai/v1",

        apiKey,

        supportsStructuredOutputs: true
    });

    return provedorGroq;
}

// retorna o modelo configurado
async function obterModeloGroq(nomeModelo) {
    const modelo = nomeModelo ||
        process.env.GROQ_MODEL ||
        "openai/gpt-oss-120b";

    const provedor = await obterProvedorGroq();

    return provedor.chatModel(modelo);
}

module.exports = {
    obterProvedorGroq,
    obterModeloGroq
};