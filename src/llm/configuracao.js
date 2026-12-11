require("dotenv").config();
require("./chaves").carregarChaves();

// retorna as configuracoes do modelo
function obterConfiguracaoLLM(opcoes = {}) {
    const provedor = opcoes.provedor ||
        process.env.LLM_PROVIDER ||
        "ollama";

    let modelo;

    if (opcoes.modelo) {
        modelo = opcoes.modelo;
    } else if (provedor === "openrouter") {
        modelo = process.env.OPENROUTER_MODEL || "";
    } else if (provedor === "cloudflare") {
        modelo = process.env.CLOUDFLARE_MODEL ||
            "@cf/qwen/qwen2.5-coder-32b-instruct";
    } else if (provedor === "groq") {
        modelo = process.env.GROQ_MODEL ||
            "openai/gpt-oss-120b";
    } else if (provedor === "nvidia") {
        modelo = process.env.NVIDIA_MODEL ||
            "nvidia/nemotron-3.5-super-vl-120b-a12b";
    } else if (provedor === "deepseek") {
        modelo = process.env.DEEPSEEK_MODEL ||
            "deepseek-v4-pro";
    } else if (provedor === "ollama") {
        modelo = process.env.OLLAMA_MODEL ||
            process.env.LLM_MODEL ||
            "qwen3.5:4b";
    } else {
        modelo = process.env.LLM_MODEL || "";
    }

    const limiteConfigurado = Number.parseInt(
        process.env.LLM_MAX_OUTPUT_TOKENS || "2048",
        10
    );

    let maxOutputTokens = 2048;

    if (
        Number.isInteger(limiteConfigurado) &&
        limiteConfigurado > 0
    ) {
        maxOutputTokens = limiteConfigurado;
    }

    return {
        provedor,
        modelo,
        maxOutputTokens
    };
}

module.exports = {
    obterConfiguracaoLLM
};
