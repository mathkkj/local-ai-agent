require("dotenv").config();

let provedorDeepSeek = null;

async function obterProvedorDeepSeek() {
    if (provedorDeepSeek) {
        return provedorDeepSeek;
    }

    const apiKey = process.env.DEEPSEEK_API_KEY;

    if (!apiKey) {
        throw new Error(
            "DEEPSEEK_API_KEY nao encontrada no arquivo .env ou chaves.json."
        );
    }

    const { createOpenAICompatible } = await import(
        "@ai-sdk/openai-compatible"
    );

    provedorDeepSeek = createOpenAICompatible({
        name: "deepseek",
        baseURL: "https://api.deepseek.com",
        apiKey,
        supportsStructuredOutputs: true
    });

    return provedorDeepSeek;
}

async function obterModeloDeepSeek(nomeModelo) {
    const modelo = nomeModelo ||
        process.env.DEEPSEEK_MODEL ||
        "deepseek-v4-pro";

    const provedor = await obterProvedorDeepSeek();

    return provedor.chatModel(modelo);
}

module.exports = {
    obterProvedorDeepSeek,
    obterModeloDeepSeek
};
