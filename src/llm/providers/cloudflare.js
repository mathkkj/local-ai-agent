
require("dotenv").config();

let provedorCloudflare = null;

// normaliza o conteudo de um evento SSE
function normalizarEventoSSE(evento) {
    const linhas = evento.split(/\r?\n/);

    const dados = linhas
        .filter(linha => linha.startsWith("data:"))
        .map(linha => linha.slice(5).replace(/^ /, ""));

    if (dados.length === 0) {
        return evento;
    }

    const conteudo = dados.join("\n");

    if (conteudo.trim() === "[DONE]") {
        return evento;
    }

    let payload;

    try {
        payload = JSON.parse(conteudo);
    } catch {
        return evento;
    }

    if (!Array.isArray(payload.choices)) {
        return evento;
    }

    let alterado = false;

    for (const escolha of payload.choices) {
        const delta = escolha.delta;

        if (
            delta &&
            typeof delta.content === "number"
        ) {
            delta.content = String(delta.content);
            alterado = true;
        }
    }

    if (!alterado) {
        return evento;
    }

    const outrasLinhas = linhas.filter(
        linha => !linha.startsWith("data:")
    );

    outrasLinhas.push(
        `data: ${JSON.stringify(payload)}`
    );

    return outrasLinhas.join("\n");
}

// cria um transformador para os eventos SSE
function criarNormalizadorSSE() {
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();

    let buffer = "";

    return new TransformStream({
        transform(chunk, controller) {
            buffer += decoder.decode(chunk, {
                stream: true
            });

            let separador;

            while (
                (separador = /\r?\n\r?\n/.exec(buffer))
            ) {
                const indice = separador.index;
                const tamanho = separador[0].length;

                const evento = buffer.slice(0, indice);

                const eventoNormalizado =
                    normalizarEventoSSE(evento);

                controller.enqueue(
                    encoder.encode(
                        eventoNormalizado + separador[0]
                    )
                );

                buffer = buffer.slice(indice + tamanho);
            }
        },

        flush(controller) {
            buffer += decoder.decode();

            if (buffer.length > 0) {
                controller.enqueue(
                    encoder.encode(
                        normalizarEventoSSE(buffer)
                    )
                );
            }
        }
    });
}

// intercepta as respostas da cloudflare
async function fetchCloudflare(input, init) {
    const resposta = await fetch(input, init);

    const contentType =
        resposta.headers.get("content-type") || "";

    // ignora respostas que nao sejam streaming SSE
    if (
        !resposta.ok ||
        !resposta.body ||
        !contentType.includes("text/event-stream")
    ) {
        return resposta;
    }

    const headers = new Headers(resposta.headers);

    // os dados da resposta podem mudar durante a normalizacao
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.delete("content-md5");
    headers.delete("etag");

    const corpo = resposta.body.pipeThrough(
        criarNormalizadorSSE()
    );

    return new Response(corpo, {
        status: resposta.status,
        statusText: resposta.statusText,
        headers
    });
}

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

        supportsStructuredOutputs: true,

        fetch: fetchCloudflare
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
