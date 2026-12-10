
require("dotenv").config();

const modelo = process.env.OLLAMA_MODEL || "qwen3.5:4b";

const esquemaAtualizacoes = {
    type: "object",
    properties: {
        updates: {
            type: "array",
            maxItems: 5,
            items: {
                type: "object",
                properties: {
                    memory_id: {
                        type: "integer",
                        minimum: 1
                    },
                    update_type: {
                        type: "string",
                        enum: [
                            "correction",
                            "complement"
                        ]
                    },
                    suggested_content: {
                        type: "string"
                    },
                    source_index: {
                        type: "integer"
                    },
                    evidence: {
                        type: "string"
                    },
                    reason: {
                        type: "string"
                    }
                },
                required: [
                    "memory_id",
                    "update_type",
                    "suggested_content",
                    "source_index",
                    "evidence",
                    "reason"
                ],
                additionalProperties: false
            }
        }
    },
    required: ["updates"],
    additionalProperties: false
};

// normaliza textos para comparacao
function normalizar(texto) {
    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/\s+/g, " ");
}

// verifica se um trecho tem formato de pergunta
function ehPergunta(texto) {
    const original = String(texto || "");
    const textoNormalizado = normalizar(original);

    if (/[?¿]/.test(original)) {
        return true;
    }

    const padroes = [
        /^(quem|qual|quais|quando|onde|como|quanto|quantos|quantas|por que|pq)\b/,
        /^(voce|vc)\s+(sabe|lembra|consegue|pode|acha|conhece)\b/,
        /^(me diga|me diz|me fala|me conte|me conta|sabe me dizer|pode me dizer)\b/,
        /^(eu\s+)?(quero|queria|gostaria)\s+saber\b/,
        /^(sera que|tem como|da para|da pra)\b/
    ];

    return padroes.some(padrao => padrao.test(textoNormalizado));
}

// separa as frases declarativas das mensagens do usuario
function extrairFontesDeclarativas(mensagensUsuario) {
    const fontes = [];

    mensagensUsuario.forEach((mensagem, mensagemIndex) => {
        if (typeof mensagem !== "string") {
            return;
        }

        const partes = mensagem.split(/(?<=[.!?])\s+|\r?\n+/u);

        for (const parte of partes) {
            const texto = parte.trim();

            if (!texto) {
                continue;
            }

            if (ehPergunta(texto)) {
                continue;
            }

            fontes.push({
                source_index: fontes.length,
                message_index: mensagemIndex,
                content: texto
            });
        }
    });

    return fontes;
}

// extrai atualizacoes de memorias existentes
async function extrairAtualizacoes(
    mensagensUsuario,
    memoriasExistentes = []
) {
    if (
        !Array.isArray(mensagensUsuario) ||
        mensagensUsuario.length === 0
    ) {
        return [];
    }

    if (
        !Array.isArray(memoriasExistentes) ||
        memoriasExistentes.length === 0
    ) {
        return [];
    }

    const fontes = extrairFontesDeclarativas(mensagensUsuario);

    if (fontes.length === 0) {
        console.log(
            "[Extrator de atualizações] Nenhuma frase declarativa encontrada."
        );

        return [];
    }

    // aceita somente memorias com ID e conteudo validos
    const memoriasValidas = memoriasExistentes.filter(memoria => {
        return (
            memoria &&
            Number.isInteger(Number(memoria.id)) &&
            Number(memoria.id) > 0 &&
            typeof memoria.content === "string" &&
            memoria.content.trim()
        );
    });

    if (memoriasValidas.length === 0) {
        return [];
    }

    const memoriasPorId = new Map();

    for (const memoria of memoriasValidas) {
        memoriasPorId.set(Number(memoria.id), memoria);
    }

    
const prompt = `
Você é o extrator de atualizações de memória do Local AI Agent.

RESPONSABILIDADE:

Comparar as mensagens recentes do usuário com as memórias existentes.

Identificar quando uma informação já registrada precisa ser
corrigida ou complementada.

Você não deve criar memórias independentes.

TIPOS DE ATUALIZAÇÃO:

1. CORRECTION

Utilize quando o usuário corrigir explicitamente uma informação
existente ou fornecer uma informação que demonstre que o registro
anterior está incorreto.

A nova versão deve substituir somente a informação corrigida.

Exemplo:

Memória existente:
"O projeto utiliza PostgreSQL."

Mensagem:
"Na verdade, meu projeto utiliza SQLite."

Resultado:
"O projeto utiliza SQLite."

2. COMPLEMENT

Utilize quando o usuário acrescentar um detalhe relevante
a uma memória existente, sem invalidar a informação anterior.

A nova versão deve preservar o conteúdo original correto
e incorporar somente o detalhe novo.

Exemplo:

Memória existente:
"O projeto utiliza SQLite."

Mensagem:
"Também utilizo PostgreSQL para relatórios."

Resultado possível:
"O projeto utiliza SQLite e utiliza PostgreSQL para relatórios."

Não acrescente informações que não foram declaradas.

QUANDO ATUALIZAR:

- Correções explícitas.
- Esclarecimentos de informações incompletas.
- Detalhes novos diretamente relacionados a uma memória existente.
- Mudanças confirmadas em preferências ou objetivos.
- Informações que tornam um registro anterior mais preciso.

QUANDO NÃO ATUALIZAR:

- Informações completamente independentes.
- Repetições.
- Possibilidades não confirmadas.
- Hipóteses e especulações.
- Informações sem relação direta com uma memória existente.
- Mensagens ambíguas.
- Detalhes passageiros sem utilidade futura.
- Informações que já estejam registradas corretamente.

DIFERENÇA ENTRE UPDATE E CREATE:

Se a informação não estiver relacionada a nenhuma memória existente,
não invente uma atualização.

Ela poderá ser analisada pelo extrator de novas memórias.

Não use uma atualização apenas porque duas informações mencionam
a mesma pessoa, tecnologia ou projeto.

CONTEXTO:

Considere todas as mensagens fornecidas e sua ordem.

- Priorize correções explícitas.
- Considere esclarecimentos posteriores.
- Resolva referências somente quando o contexto permitir.
- Não utilize respostas anteriores do assistente como evidência.
- Utilize exclusivamente as mensagens do usuário.

MEMÓRIAS EXISTENTES:

Cada memória possui um ID.

- Utilize exatamente o ID recebido.
- Nunca invente IDs.
- Selecione a memória mais diretamente relacionada.
- Não atualize várias memórias por uma associação vaga.
- Não modifique informações que não foram questionadas ou complementadas.

CONTEÚDO SUGERIDO:

A sugestão deve representar a memória completa após a atualização.

- Preserve todas as informações anteriores que continuam corretas.
- Substitua informações incorretas quando houver correção.
- Acrescente somente detalhes novos e relevantes.
- Não repita informações.
- Não invente acontecimentos.
- Não transforme possibilidades em fatos.
- Não transforme propostas em acontecimentos realizados.
- Escreva em português brasileiro.
- Utilize terceira pessoa.
- Utilize "o usuário" para identificar o usuário.
- Evite primeira pessoa e referências como "meu", "minha" e "comigo".
- Não misture perspectivas narrativas.
- Limite o conteúdo a 250 caracteres.

EVIDÊNCIA:

Cada atualização deve conter:

- memory_id: ID da memória existente.
- update_type: correction ou complement.
- suggested_content: conteúdo completo sugerido.
- source_index: índice da frase que sustenta a alteração.
- evidence: trecho literal da mensagem original.
- reason: justificativa objetiva.

A evidência deve existir literalmente na frase original.

Ela precisa comprovar o detalhe novo ou a correção realizada.

Não invente evidências.

APROVAÇÃO:

As atualizações são apenas sugestões.

Você não deve afirmar que uma memória foi alterada.
A aplicação depende da aprovação do usuário pelo sistema.

Se não houver atualização suficientemente clara,
retorne:

{"updates":[]}

Prefira não sugerir nenhuma alteração a modificar uma memória incorretamente.

Retorne exclusivamente o JSON definido pelo esquema.
`;


    const dadosEntrada = {
        mensagens_usuario: fontes.map(fonte => ({
            source_index: fonte.source_index,
            content: fonte.content
        })),

        memorias_existentes: memoriasValidas.map(memoria => ({
            id: Number(memoria.id),
            content: memoria.content,
            category: memoria.category || "geral"
        }))
    };

    const resposta = await fetch(
        "http://127.0.0.1:11434/api/chat",
        {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                model: modelo,
                think: false,

                messages: [
                    {
                        role: "system",
                        content: prompt
                    },
                    {
                        role: "user",
                        content: JSON.stringify(dadosEntrada)
                    }
                ],

                format: esquemaAtualizacoes,
                stream: false,

                options: {
                    temperature: 0,
                    num_predict: 768
                }
            }),

            signal: AbortSignal.timeout(600000)
        }
    );

    if (!resposta.ok) {
        const detalhes = await resposta.text();

        throw new Error(
            `Erro HTTP ${resposta.status}: ${detalhes}`
        );
    }

    const dados = await resposta.json();
    const conteudo = dados.message?.content;

    if (
        typeof conteudo !== "string" ||
        !conteudo.trim()
    ) {
        console.error("[Extrator de atualizações] Resposta vazia:", {
            thinkingLength: dados.message?.thinking?.length || 0,
            tokensGerados: dados.eval_count || 0,
            motivoFinalizacao: dados.done_reason || "desconhecido"
        });

        throw new Error(
            "O extrator de atualizacoes nao retornou conteudo."
        );
    }

    let resultado;

    try {
        resultado = JSON.parse(conteudo);

    } catch {
        console.error(
            "[Extrator de atualizações] JSON recebido:",
            conteudo
        );

        throw new Error(
            "O extrator de atualizacoes retornou um JSON invalido."
        );
    }

    if (!Array.isArray(resultado.updates)) {
        console.log(
            "[Extrator de atualizações] Estrutura de resposta invalida."
        );

        return [];
    }

    const resultadoPorMemoria = new Map();

    let descartadas = 0;

    // registra o motivo de cada rejeicao
    function descartarAtualizacao(motivo) {
        descartadas++;

        console.log(
            `[Extrator de atualizações] Sugestão descartada: ${motivo}`
        );
    }

    for (const atualizacao of resultado.updates) {
        if (
            !atualizacao ||
            !Number.isInteger(atualizacao.memory_id) ||
            !Number.isInteger(atualizacao.source_index) ||
            typeof atualizacao.update_type !== "string" ||
            typeof atualizacao.suggested_content !== "string" ||
            typeof atualizacao.evidence !== "string" ||
            typeof atualizacao.reason !== "string"
        ) {
            descartarAtualizacao("estrutura da sugestao invalida");
            continue;
        }

        if (
            atualizacao.update_type !== "correction" &&
            atualizacao.update_type !== "complement"
        ) {
            descartarAtualizacao("tipo de atualizacao invalido");
            continue;
        }

        const memoria = memoriasPorId.get(
            atualizacao.memory_id
        );

        if (!memoria) {
            descartarAtualizacao(
                `memoria ${atualizacao.memory_id} nao encontrada`
            );

            continue;
        }

        const fonte = fontes[atualizacao.source_index];

        if (!fonte) {
            descartarAtualizacao(
                `fonte ${atualizacao.source_index} nao encontrada`
            );

            continue;
        }

        const texto = atualizacao.suggested_content.trim();
        const evidencia = atualizacao.evidence.trim();
        const motivo = atualizacao.reason.trim();

        if (
            !texto ||
            texto.length > 250 ||
            evidencia.length < 4 ||
            !motivo ||
            motivo.length > 300
        ) {
            descartarAtualizacao(
                "conteudo, evidencia ou motivo invalido"
            );

            continue;
        }

        // a evidencia precisa existir na mensagem original
        if (
            !normalizar(fonte.content).includes(
                normalizar(evidencia)
            )
        ) {
            descartarAtualizacao(
                "evidencia nao encontrada na mensagem original"
            );

            continue;
        }

        // perguntas nao podem justificar atualizacoes
        if (ehPergunta(fonte.content)) {
            descartarAtualizacao(
                "mensagem de origem identificada como pergunta"
            );

            continue;
        }

        // impede sugestoes que nao alteram o conteudo
        if (
            normalizar(texto) === normalizar(memoria.content)
        ) {
            descartarAtualizacao(
                "conteudo sugerido igual ao atual"
            );

            continue;
        }

        // registra o tipo de alteracao no motivo
        let motivoFinal = motivo;

        if (atualizacao.update_type === "correction") {
            motivoFinal = `Correção: ${motivo}`;
        }

        if (atualizacao.update_type === "complement") {
            motivoFinal = `Complementação: ${motivo}`;
        }

        const candidata = {
            memory_id: atualizacao.memory_id,
            update_type: atualizacao.update_type,

            suggested_content: texto,
            evidence: evidencia,
            reason: motivoFinal,

            source_index: atualizacao.source_index,
            source_message_index: fonte.message_index,
            source_text: fonte.content,

            original_content: memoria.content
        };

        // mantem apenas uma sugestao por memoria
        const existente = resultadoPorMemoria.get(
            atualizacao.memory_id
        );

        if (!existente) {
            resultadoPorMemoria.set(
                atualizacao.memory_id,
                candidata
            );

            continue;
        }

        // prioriza a mensagem mais recente
        if (
            candidata.source_index > existente.source_index
        ) {
            resultadoPorMemoria.set(
                atualizacao.memory_id,
                candidata
            );

            descartarAtualizacao(
                "sugestao anterior substituida por uma mensagem mais recente"
            );

            continue;
        }

        descartarAtualizacao(
            "outra sugestao mais recente ja existe para essa memoria"
        );
    }

    const resultadoFinal = [
        ...resultadoPorMemoria.values()
    ];

    console.log(
        `[Extrator de atualizações] ${resultadoFinal.length} sugestão(ões) válida(s); ${descartadas} descartada(s).`
    );

    return resultadoFinal;
}

module.exports = {
    extrairAtualizacoes
};
