
const {
    gerarTexto,
    gerarTextoStreaming,
    gerarObjeto
} = require("../src/llm/gerenciador");

async function testarTexto() {
    console.log("\nTESTE DE TEXTO\n");

    const resultado = await gerarTexto({
        prompt: "Explique brevemente o que e JavaScript."
    });

    console.log(resultado.text);
}

async function testarStreaming() {
    console.log("\nTESTE DE STREAMING\n");

    const resultado = await gerarTextoStreaming({
        prompt: "Explique brevemente o que e SQLite.",

        onToken: trecho => {
            process.stdout.write(trecho);
        }
    });

    console.log("\n\nStreaming finalizado.");

    return resultado;
}

async function testarObjeto() {
    console.log("\nTESTE DE JSON ESTRUTURADO\n");

    const resultado = await gerarObjeto({
        schema: {
            type: "object",
            properties: {
                linguagem: {
                    type: "string"
                },
                categoria: {
                    type: "string"
                },
                interpretacao: {
                    type: "string"
                }
            },
            required: [
                "linguagem",
                "categoria",
                "interpretacao"
            ],
            additionalProperties: false
        },

        temperature: 0,
        maxOutputTokens: 512,

        prompt: "Gere um objeto sobre JavaScript. A categoria deve ser uma classificacao curta."
    });

    console.dir(resultado, {
        depth: null,
        colors: true
    });
}

// mostra detalhes dos erros da API
function mostrarErroDetalhado(erro) {
    console.error("\nErro:", erro.message || erro);

    let atual = erro;
    let nivel = 0;
    const visitados = new Set();

    while (
        atual &&
        !visitados.has(atual) &&
        nivel < 4
    ) {
        visitados.add(atual);

        if (nivel > 0) {
            console.error(
                `\nCausa ${nivel}:`,
                atual.message || atual
            );
        }

        if (atual.statusCode) {
            console.error("Status HTTP:", atual.statusCode);
        }

        if (atual.url) {
            console.error("URL:", atual.url);
        }

        if (atual.isRetryable !== undefined) {
            console.error("Pode tentar novamente:", atual.isRetryable);
        }

        if (atual.responseBody) {
            console.error("\nResposta do provedor:");

            try {
                const corpo = typeof atual.responseBody === "string"
                    ? JSON.parse(atual.responseBody)
                    : atual.responseBody;

                console.dir(corpo, {
                    depth: null,
                    colors: true
                });
            } catch {
                console.error(atual.responseBody);
            }
        }

        atual = atual.cause;
        nivel++;
    }

    process.exitCode = 1;
}

async function iniciar() {
    const teste = process.argv[2] || "texto";

    if (teste === "texto") {
        await testarTexto();
    } else if (teste === "stream") {
        await testarStreaming();
    } else if (teste === "objeto") {
        await testarObjeto();
    } else if (teste === "todos") {
        await testarTexto();
        await testarStreaming();
        await testarObjeto();
    } else {
        throw new Error("Teste desconhecido.");
    }

    console.log("\nTeste finalizado!");
}

iniciar().catch(mostrarErroDetalhado);
