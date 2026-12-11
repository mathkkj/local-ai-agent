const fs = require("node:fs");
const path = require("node:path");

const caminhoChaves = path.join(__dirname, "..", "..", "chaves.json");
const caminhoExemplo = path.join(__dirname, "..", "..", "chaves.exemplo.json");

const chavesPermitidas = [
    "OPENROUTER_API_KEY",
    "CLOUDFLARE_ACCOUNT_ID",
    "CLOUDFLARE_API_TOKEN",
    "GROQ_API_KEY",
    "NVIDIA_API_KEY",
    "DEEPSEEK_API_KEY",
    "OPENAI_API_KEY"
];

function lerChaves() {
    if (!fs.existsSync(caminhoChaves)) {
        const iniciais = fs.existsSync(caminhoExemplo)
            ? fs.readFileSync(caminhoExemplo, "utf8")
            : JSON.stringify(
                Object.fromEntries(chavesPermitidas.map(nome => [nome, ""])),
                null,
                2
            );

        let valoresLegados = {};
        const caminhoLegado = path.join(__dirname, "..", "..", "config.local.js");

        if (fs.existsSync(caminhoLegado)) {
            try {
                valoresLegados = require(caminhoLegado) || {};
            } catch {
                valoresLegados = {};
            }
        }

        const base = JSON.parse(iniciais);
        for (const nome of chavesPermitidas) {
            if (typeof valoresLegados[nome] === "string" && valoresLegados[nome].trim()) {
                base[nome] = valoresLegados[nome].trim();
            }
        }

        try {
            fs.writeFileSync(caminhoChaves, `${JSON.stringify(base, null, 2)}\n`, {
                encoding: "utf8",
                flag: "wx",
                mode: 0o600
            });
            console.log("[Configuração] Criei chaves.json para esta cópia do projeto.");
        } catch (erro) {
            if (erro.code !== "EEXIST") throw erro;
        }
    }

    let chaves;

    try {
        chaves = JSON.parse(fs.readFileSync(caminhoChaves, "utf8"));
    } catch (erro) {
        throw new Error(
            `Nao foi possivel ler chaves.json: ${erro.message}`
        );
    }

    if (!chaves || typeof chaves !== "object" || Array.isArray(chaves)) {
        throw new Error("chaves.json precisa conter um objeto JSON.");
    }

    return chaves;
}

function carregarChaves() {
    const chaves = lerChaves();

    for (const nome of chavesPermitidas) {
        const valor = chaves[nome];

        // Variaveis definidas no sistema e no .env continuam tendo prioridade.
        if (!process.env[nome] && typeof valor === "string" && valor.trim()) {
            process.env[nome] = valor.trim();
        }
    }

    return chaves;
}

function salvarChaves(atualizacoes = {}) {
    const chavesAtuais = lerChaves();
    const novasChaves = { ...chavesAtuais };

    for (const [nome, valor] of Object.entries(atualizacoes)) {
        if (!chavesPermitidas.includes(nome)) {
            throw new Error(`A chave ${nome} nao pode ser salva em chaves.json.`);
        }

        novasChaves[nome] = String(valor || "").trim();
    }

    fs.writeFileSync(
        caminhoChaves,
        `${JSON.stringify(novasChaves, null, 2)}\n`,
        { encoding: "utf8", mode: 0o600 }
    );
}

module.exports = {
    caminhoChaves,
    lerChaves,
    carregarChaves,
    salvarChaves
};
