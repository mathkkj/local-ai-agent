
require("dotenv").config();

let provedorOpenRouter = null;

// carrega o provedor openrouter uma unica vez
async function obterProvedorOpenRouter() {
    if (provedorOpenRouter) {
        return provedorOpenRouter;
    }

    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!apiKey) {
        throw new Error(
            "OPENROUTER_API_KEY nao encontrada no arquivo .env."
        );
    }

    const { createOpenAICompatible } = await import(
        "@ai-sdk/openai-compatible"
    );

    const headers = {};

    if (process.env.OPENROUTER_SITE_URL) {
        headers["HTTP-Referer"] = process.env.OPENROUTER_SITE_URL;
    }

    if (process.env.OPENROUTER_APP_NAME) {
        headers["X-Title"] = process.env.OPENROUTER_APP_NAME;
    }

    provedorOpenRouter = createOpenAICompatible({
        name: "openrouter",
        baseURL: "https://openrouter.ai/api/v1",
        apiKey,
        headers,

        supportsStructuredOutputs: true

    });

    return provedorOpenRouter;
}

// retorna o modelo configurado
async function obterModeloOpenRouter(nomeModelo) {
    const modelo = nomeModelo ||
        process.env.OPENROUTER_MODEL;

    if (!modelo) {
        throw new Error(
            "OPENROUTER_MODEL nao configurado no arquivo .env."
        );
    }

    const provedor = await obterProvedorOpenRouter();

    return provedor.chatModel(modelo);
}

module.exports = {
    obterProvedorOpenRouter,
    obterModeloOpenRouter
};
