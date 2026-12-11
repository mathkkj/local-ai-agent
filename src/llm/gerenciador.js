const {
    obterConfiguracaoLLM
} = require("./configuracao");

const {
    obterModeloOllama
} = require("./providers/ollama");

const {
    obterModeloOpenRouter
} = require("./providers/openrouter");

const {
    obterModeloCloudflare
} = require("./providers/cloudflare");

const {
    obterModeloGroq
} = require("./providers/groq");

const {
    obterModeloNvidia
} = require("./providers/nvidia");

const {
    obterModeloDeepSeek
} = require("./providers/deepseek");

// carrega o sdk uma unica vez
let sdkPromise = null;

async function obterSDK() {
    if (!sdkPromise) {
        sdkPromise = import("ai");
    }

    return sdkPromise;
}

// resolve o modelo configurado
async function obterModeloLLM(opcoes = {}) {
    const configuracao = obterConfiguracaoLLM(opcoes);

    if (configuracao.provedor === "ollama") {
        return obterModeloOllama(configuracao.modelo);
    }

    if (configuracao.provedor === "openrouter") {
        return obterModeloOpenRouter(configuracao.modelo);
    }

    if (configuracao.provedor === "cloudflare") {
        return obterModeloCloudflare(configuracao.modelo);
    }

    if (configuracao.provedor === "groq") {
        return obterModeloGroq(configuracao.modelo);
    }

    if (configuracao.provedor === "nvidia") {
        return obterModeloNvidia(configuracao.modelo);
    }

    if (configuracao.provedor === "deepseek") {
        return obterModeloDeepSeek(configuracao.modelo);
    }

    throw new Error(
        `Provedor "${configuracao.provedor}" ainda nao implementado.`
    );
}

// separa instrucoes das mensagens da conversa
function prepararMensagens(opcoes) {
    const mensagens = Array.isArray(opcoes.messages)
        ? opcoes.messages
        : [];

    const mensagensSistema = [];
    const mensagensConversa = [];

    for (const mensagem of mensagens) {
        if (mensagem.role === "system") {
            if (
                typeof mensagem.content === "string" &&
                mensagem.content.trim()
            ) {
                mensagensSistema.push(mensagem.content);
            }

            continue;
        }

        mensagensConversa.push(mensagem);
    }

    const instrucoes = [
        opcoes.instructions,
        ...mensagensSistema
    ].filter(
        texto => typeof texto === "string" && texto.trim()
    );

    const parametros = {
        ...opcoes,
        messages: mensagensConversa
    };

    if (instrucoes.length > 0) {
        parametros.instructions = instrucoes.join("\n\n");
    }

    return parametros;
}

// configura opcoes especificas do provedor
function prepararOpcoesProvedor(opcoes, configuracao) {
    const providerOptions = {
        ...(opcoes.providerOptions || {})
    };

    if (configuracao.provedor === "ollama") {
        providerOptions.ollama = {
            ...(providerOptions.ollama || {}),
            reasoningEffort:
                process.env.OLLAMA_REASONING_EFFORT || "none"
        };
    }

    return {
        ...opcoes,
        providerOptions
    };
}

// gera uma resposta completa
async function gerarTexto(opcoes = {}) {
    const configuracao = obterConfiguracaoLLM(opcoes);

    const parametrosPreparados = prepararMensagens(opcoes);

    const parametrosLLM = prepararOpcoesProvedor(
        parametrosPreparados,
        configuracao
    );

    const modelo = await obterModeloLLM(opcoes);

    const { generateText } = await obterSDK();

    const resultado = await generateText({
        ...parametrosLLM,
        model: modelo,
        maxOutputTokens:
            opcoes.maxOutputTokens ?? configuracao.maxOutputTokens
    });

    return resultado;
}

// gera uma resposta em streaming
async function gerarTextoStreaming(opcoes = {}) {
    const configuracao = obterConfiguracaoLLM(opcoes);

    const {
        onToken,
        onError,
        ...parametros
    } = opcoes;

    const parametrosPreparados = prepararMensagens(parametros);

    const parametrosLLM = prepararOpcoesProvedor(
        parametrosPreparados,
        configuracao
    );

    const modelo = await obterModeloLLM(opcoes);

    const { streamText } = await obterSDK();

    let erroStream = null;
    let texto = "";

    const resultado = streamText({
        ...parametrosLLM,
        model: modelo,
        maxOutputTokens:
            opcoes.maxOutputTokens ?? configuracao.maxOutputTokens,

        onError: evento => {
            erroStream = evento.error;

            if (typeof onError === "function") {
                onError(evento.error);
            }
        }
    });

    for await (const trecho of resultado.textStream) {
        texto += trecho;

        if (typeof onToken === "function") {
            onToken(trecho);
        }
    }

    if (erroStream) {
        throw erroStream;
    }

    return texto;
}

// gera um objeto seguindo um esquema
async function gerarObjeto(opcoes = {}) {
    const configuracao = obterConfiguracaoLLM(opcoes);

    const {
        schema,
        nomeSaida,
        descricaoSaida,
        ...parametros
    } = opcoes;

    if (!schema) {
        throw new Error(
            "Um esquema e obrigatorio para gerar o objeto."
        );
    }

    const parametrosPreparados = prepararMensagens(parametros);

    const parametrosLLM = prepararOpcoesProvedor(
        parametrosPreparados,
        configuracao
    );

    const modelo = await obterModeloLLM(opcoes);

    const {
        generateText,
        Output,
        jsonSchema
    } = await obterSDK();

    const resultado = await generateText({
        ...parametrosLLM,
        model: modelo,

        maxOutputTokens:
            opcoes.maxOutputTokens ?? configuracao.maxOutputTokens,

        output: Output.object({
            schema: jsonSchema(schema),
            name: nomeSaida,
            description: descricaoSaida
        }),

        maxRetries: 0,

        timeout: {
            totalMs: 660000
        }
    });

    return resultado.output;
}

module.exports = {
    obterModeloLLM,
    gerarTexto,
    gerarTextoStreaming,
    gerarObjeto
};
