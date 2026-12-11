require("dotenv").config();

let provedorNvidia = null;

async function obterProvedorNvidia() {
    if (provedorNvidia) {
        return provedorNvidia;
    }

    const apiKey = process.env.NVIDIA_API_KEY;

    if (!apiKey) {
        throw new Error(
            "NVIDIA_API_KEY nao encontrada no arquivo .env ou chaves.json."
        );
    }

    const { createOpenAICompatible } = await import(
        "@ai-sdk/openai-compatible"
    );

    provedorNvidia = createOpenAICompatible({
        name: "nvidia",
        baseURL: "https://integrate.api.nvidia.com/v1",
        apiKey,
        supportsStructuredOutputs: true
    });

    return provedorNvidia;
}

async function obterModeloNvidia(nomeModelo) {
    const modelo = nomeModelo ||
        process.env.NVIDIA_MODEL ||
        "nvidia/nemotron-3.5-super-vl-120b-a12b";

    const provedor = await obterProvedorNvidia();

    return provedor.chatModel(modelo);
}

module.exports = {
    obterProvedorNvidia,
    obterModeloNvidia
};
