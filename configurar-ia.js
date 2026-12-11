const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const {
    carregarChaves,
    salvarChaves
} = require("./src/llm/chaves");

const caminhoEnv = path.join(__dirname, ".env");
require("dotenv").config({
    path: caminhoEnv
});

const credenciaisManuais = carregarChaves();

function criarInterface() {
    return readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
}

let rl = criarInterface();

// pergunta ao usuario
function perguntar(mensagem, padrao = "") {
    const sufixo = padrao ? ` [${padrao}]` : "";

    return new Promise(resolve => {
        rl.question(`${mensagem}${sufixo}: `, resposta => {
            resolve(String(resposta || "").trim() || padrao);
        });
    });
}

// pergunta sem mostrar o texto digitado
async function perguntarOculto(mensagem) {
    const entrada = process.stdin;

    // alternativa para terminais sem suporte a modo oculto
    if (!entrada.isTTY || typeof entrada.setRawMode !== "function") {
        return perguntar(`${mensagem} (entrada visivel)`);
    }

    rl.close();

    let resposta;

    try {
        resposta = await new Promise((resolve, reject) => {
            readline.emitKeypressEvents(entrada);

            const modoAnterior = Boolean(entrada.isRaw);

            let valor = "";
            let finalizado = false;

            process.stdout.write(`${mensagem}: `);

            function finalizar(erro = null) {
                if (finalizado) {
                    return;
                }

                finalizado = true;

                entrada.off("keypress", aoPressionar);
                entrada.setRawMode(modoAnterior);

                process.stdout.write("\n");

                if (erro) {
                    reject(erro);
                } else {
                    resolve(valor);
                }
            }

            function aoPressionar(caractere, tecla = {}) {
                if (tecla.ctrl && tecla.name === "c") {
                    finalizar(new Error("Configuracao cancelada."));
                    return;
                }

                if (tecla.name === "return") {
                    finalizar();
                    return;
                }

                if (tecla.name === "backspace") {
                    valor = [...valor].slice(0, -1).join("");
                    process.stdout.write("\b \b");
                    return;
                }

                if (
                    caractere &&
                    !tecla.ctrl &&
                    !tecla.meta
                ) {
                    valor += caractere;
                    process.stdout.write("*");
                }
            }

            entrada.setRawMode(true);
            entrada.resume();
            entrada.on("keypress", aoPressionar);
        });
    } finally {
        rl = criarInterface();
    }

    return String(resposta || "").trim();
}

// pergunta um valor obrigatorio
async function perguntarObrigatorio(mensagem) {
    let resposta = "";

    while (!resposta) {
        resposta = await perguntar(mensagem);

        if (!resposta) {
            console.log("Esse campo e obrigatorio.");
        }
    }

    return resposta;
}

// pergunta uma chave ou utiliza a configurada no codigo
async function obterChave(mensagem, variavelEnv) {
    const atual = process.env[variavelEnv] || "";

    const aviso = atual
        ? " (Enter para manter a chave atual)"
        : "";

    const digitada = await perguntarOculto(
        `${mensagem}${aviso}`
    );

    const chave = digitada || atual;

    if (!chave) {
        throw new Error(
            `${variavelEnv} nao foi preenchida.`
        );
    }

    return chave;
}

// provedores disponiveis
const provedores = [
    {
        id: "ollama",
        nome: "Ollama",
        modeloEnv: "OLLAMA_MODEL",
        modeloPadrao: "qwen3.5:4b"
    },
    {
        id: "openrouter",
        nome: "OpenRouter",
        modeloEnv: "OPENROUTER_MODEL",
        modeloPadrao: "openrouter/free"
    },
    {
        id: "cloudflare",
        nome: "Cloudflare Workers AI",
        modeloEnv: "CLOUDFLARE_MODEL",
        modeloPadrao: "@cf/qwen/qwen2.5-coder-32b-instruct"
    },
    {
        id: "groq",
        nome: "Groq",
        modeloEnv: "GROQ_MODEL",
        modeloPadrao: "openai/gpt-oss-120b"
    },
    {
        id: "nvidia",
        nome: "NVIDIA Nemotron 3.5 Super VL",
        modeloEnv: "NVIDIA_MODEL",
        modeloPadrao: "nvidia/nemotron-3.5-super-vl-120b-a12b"
    },
    {
        id: "deepseek",
        nome: "DeepSeek",
        modeloEnv: "DEEPSEEK_MODEL",
        modeloPadrao: "deepseek-v4-pro"
    }
];

// escolhe o provedor
async function escolherProvedor() {
    console.log("\n==============================");
    console.log("     CONFIGURAR LOCAL AI");
    console.log("==============================\n");

    provedores.forEach((provedor, indice) => {
        console.log(`${indice + 1}. ${provedor.nome}`);
    });

    while (true) {
        const escolha = await perguntar("\nEscolha o provedor");

        const indice = Number(escolha) - 1;

        if (
            Number.isInteger(indice) &&
            provedores[indice]
        ) {
            return provedores[indice];
        }

        console.log("Opcao invalida.");
    }
}

// escolhe o modelo
async function escolherModelo(provedor) {
    const modeloAtual =
        process.env[provedor.modeloEnv] ||
        provedor.modeloPadrao;

    console.log("\nModelos:");

    console.log(`1. Manter modelo atual (${modeloAtual})`);
    console.log("2. Digitar outro modelo");

    while (true) {
        const escolha = await perguntar(
            "\nEscolha o modelo",
            "1"
        );

        if (escolha === "1") {
            return modeloAtual;
        }

        if (escolha === "2") {
            return perguntarObrigatorio(
                "Digite o ID do modelo"
            );
        }

        console.log("Opcao invalida.");
    }
}

// solicita as credenciais do provedor
async function configurarCredenciais(provedor) {
    const configuracao = {};

    if (provedor.id === "openrouter") {
        configuracao.OPENROUTER_API_KEY =
            await obterChave(
                "Chave da API OpenRouter",
                "OPENROUTER_API_KEY"
            );
    }

    if (provedor.id === "cloudflare") {
        const accountAtual =
            process.env.CLOUDFLARE_ACCOUNT_ID ||
            credenciaisManuais.CLOUDFLARE_ACCOUNT_ID ||
            "";

        let accountId = await perguntar(
            "Cloudflare Account ID (Enter para manter)",
            accountAtual
        );

        if (!accountId) {
            accountId = await perguntarObrigatorio(
                "Cloudflare Account ID"
            );
        }

        configuracao.CLOUDFLARE_ACCOUNT_ID = accountId;

        configuracao.CLOUDFLARE_API_TOKEN =
            await obterChave(
                "Cloudflare API Token",
                "CLOUDFLARE_API_TOKEN"
            );
    }

    if (provedor.id === "groq") {
        configuracao.GROQ_API_KEY =
            await obterChave(
                "Chave da API Groq",
                "GROQ_API_KEY"
            );
    }

    if (provedor.id === "nvidia") {
        configuracao.NVIDIA_API_KEY =
            await obterChave(
                "Chave da API NVIDIA",
                "NVIDIA_API_KEY"
            );
    }

    if (provedor.id === "deepseek") {
        configuracao.DEEPSEEK_API_KEY =
            await obterChave(
                "Chave da API DeepSeek",
                "DEEPSEEK_API_KEY"
            );
    }

    return configuracao;
}

// salva as configuracoes sem apagar o restante do .env
function salvarConfiguracoes(atualizacoes) {
    let conteudo = fs.existsSync(caminhoEnv)
        ? fs.readFileSync(caminhoEnv, "utf8")
        : "";

    const separador = conteudo.includes("\r\n")
        ? "\r\n"
        : "\n";

    let linhas = conteudo
        ? conteudo.split(/\r?\n/)
        : [];

    if (linhas.length === 1 && linhas[0] === "") {
        linhas = [];
    }

    for (const [chave, valor] of Object.entries(atualizacoes)) {
        const padrao = new RegExp(
            `^\\s*${chave}\\s*=`
        );

        let encontrado = false;

        linhas = linhas.map(linha => {
            if (padrao.test(linha)) {
                if (!encontrado) {
                    encontrado = true;

                    return `${chave}=${JSON.stringify(String(valor))}`;
                }

                return null;
            }

            return linha;
        }).filter(linha => linha !== null);

        if (!encontrado) {
            linhas.push(
                `${chave}=${JSON.stringify(String(valor))}`
            );
        }
    }

    const texto = linhas.join(separador)
        .replace(/(?:\r?\n)+$/, "");

    fs.writeFileSync(
        caminhoEnv,
        texto + separador,
        {
            encoding: "utf8",
            mode: 0o600
        }
    );
}

// fluxo principal
async function iniciarConfiguracao() {
    const provedor = await escolherProvedor();

    console.log(`\nProvedor escolhido: ${provedor.nome}`);

    const credenciais = await configurarCredenciais(provedor);

    const modelo = await escolherModelo(provedor);

    salvarChaves(credenciais);

    const atualizacoes = {
        LLM_PROVIDER: provedor.id,

        [provedor.modeloEnv]: modelo
    };

    salvarConfiguracoes(atualizacoes);

    console.log("\n==============================");
    console.log("   CONFIGURACAO CONCLUIDA");
    console.log("==============================");

    console.log(`Provedor: ${provedor.nome}`);
    console.log(`Modelo: ${modelo}`);
    console.log("Arquivo .env atualizado com provedor e modelo.");
    console.log("Arquivo chaves.json atualizado com as credenciais.");

    console.log("\nExecute npm start para iniciar o agente.");
}

iniciarConfiguracao()
    .catch(erro => {
        console.error("\nErro:", erro.message);
        process.exitCode = 1;
    })
    .finally(() => {
        rl.close();
    });
