require("dotenv").config();

let provedorCloudflare = null;

// carrega o provedor cloudflare uma unica vez
async function obterProvedorCloudflare() {
    if (provedorCloudflare) {
        return provedorCloudflare;
    }

    const apiToken = process.env.CLOUDFLARE_API_TOKEN;
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;

    if (!apiToken) {
        throw new Error(
            "CLOUDFLARE_API_TOKEN nao encontrada no arquivo .env."
        );
    }

    if (!accountId) {
        throw new Error(
            "CLOUDFLARE_ACCOUNT_ID nao encontrada no arquivo .env."
        );
    }

    const { createOpenAICompatible } = await import(
        "@ai-sdk/openai-compatible"
    );

    provedorCloudflare = createOpenAICompatible({
        name: "cloudflare",

        baseURL:
            `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/v1`,

        apiKey: apiToken,

        supportsStructuredOutputs: true
    });

    return provedorCloudflare;
}

// retorna o modelo configurado
async function obterModeloCloudflare(nomeModelo) {
    const modelo = nomeModelo ||
        process.env.CLOUDFLARE_MODEL ||
        "@cf/qwen/qwen2.5-coder-32b-instruct";

    const provedor = await obterProvedorCloudflare();

    return provedor.chatModel(modelo);
}

module.exports = {
    obterProvedorCloudflare,
    obterModeloCloudflare
};