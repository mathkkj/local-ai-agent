
require("dotenv").config();

let provedorOpenAI = null;

// cria o provedor da openai
async function obterProvedorOpenAI() {
    if (provedorOpenAI) {
        return provedorOpenAI;
    }

    const apiKey = process.env.OPENAI_API_KEY;

    if (!apiKey) {
        throw new Error(
            "OPENAI_API_KEY nao encontrada no arquivo .env."
        );
    }

    const { createOpenAI } = await import("@ai-sdk/openai");

    provedorOpenAI = createOpenAI({
        apiKey
    });

    return provedorOpenAI;
}

// obtem um modelo da openai
async function obterModeloOpenAI(nomeModelo) {
    const provedor = await obterProvedorOpenAI();

    const modelo = nomeModelo ||
        process.env.OPENAI_MODEL ||
        "gpt-4.1-mini";

    return provedor.chat(modelo);
}

module.exports = {
    obterProvedorOpenAI,
    obterModeloOpenAI
};
    