
require("dotenv").config();

const {
    Agent,
    setGlobalDispatcher
} = require("undici");

// aumenta os limites de comunicacao HTTP
const agenteHttp = new Agent({
    connectTimeout: 30000,
    headersTimeout: 600000,
    bodyTimeout: 600000
});

setGlobalDispatcher(agenteHttp);

let provedorOllama = null;

// cria o provedor do ollama
async function obterProvedorOllama() {
    if (provedorOllama) {
        return provedorOllama;
    }

    const {
        createOpenAICompatible
    } = await import("@ai-sdk/openai-compatible");

    provedorOllama = createOpenAICompatible({
        name: "ollama",
        baseURL: process.env.OLLAMA_BASE_URL ||
            "http://127.0.0.1:11434/v1",

        supportsStructuredOutputs: true
    });

    return provedorOllama;
}

// obtem um modelo do ollama
async function obterModeloOllama(nomeModelo) {
    const provedor = await obterProvedorOllama();

    const modelo = nomeModelo ||
        process.env.OLLAMA_MODEL ||
        "qwen3.5:4b";

    return provedor(modelo);
}

module.exports = {
    obterProvedorOllama,
    obterModeloOllama
};
