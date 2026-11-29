
const readline = require("node:readline");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const modelo = "qwen3.5:4b";

const mensagens = [
    {
        role: "system",
        content: "Você é um assistente de IA local, útil, claro e objetivo. Seu nome é Local AI Agent."
    }
];

function perguntar(texto) {
    return new Promise(resolve => {
        rl.question(texto, resolve);
    });
}

async function conversar(entrada) {
    mensagens.push({
        role: "user",
        content: entrada
    });

    try {
        const resposta = await fetch("http://127.0.0.1:11434/api/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: modelo,
                messages: mensagens,
                stream: false
            }),
            signal: AbortSignal.timeout(600000)
        });

        if (!resposta.ok) {
            throw new Error(`Erro HTTP: ${resposta.status}`);
        }

        const dados = await resposta.json();
        const conteudo = dados.message.content;

        mensagens.push({
            role: "assistant",
            content: conteudo
        });

        return conteudo;

    } catch (erro) {
        mensagens.pop();

        console.error("Erro:", erro.message);
        console.error("Causa:", erro.cause);

        throw erro;
    }
}

async function iniciar() {
    console.log("\n==============================");
    console.log("       LOCAL AI AGENT");
    console.log("==============================");
    console.log(`modelo: ${modelo}`);
    console.log("digite /sair para encerrar.\n");

    while (true) {
        const entrada = await perguntar("você: ");

        if (entrada.trim().toLowerCase() === "/sair") {
            break;
        }

        if (!entrada.trim()) {
            continue;
        }

        try {
            console.log("\npensando...\n");

            const resposta = await conversar(entrada);

            console.log("agente:", resposta, "\n");

        } catch (erro) {
            console.error("erro ao conversar:", erro.message);
        }
    }

    rl.close();
    console.log("\nAgente encerrado.");
}

iniciar();
