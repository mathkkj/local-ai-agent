
require("dotenv").config();

const modelo = process.env.OLLAMA_MODEL || "qwen3.5:4b";

const tiposPermitidos = [
    "uses",
    "part_of",
    "depends_on",
    "updates",
    "replaces",
    "contradicts",
    "related_to"
];

const esquemaRelacionamentos = {
    type: "object",
    properties: {
        relationships: {
            type: "array",
            maxItems: 8,
            items: {
                type: "object",
                properties: {
                    source_memory_id: {
                        type: "integer"
                    },
                    target_memory_id: {
                        type: "integer"
                    },
                    relation_type: {
                        type: "string",
                        enum: tiposPermitidos
                    },
                    reason: {
                        type: "string"
                    }
                },
                required: [
                    "source_memory_id",
                    "target_memory_id",
                    "relation_type",
                    "reason"
                ],
                additionalProperties: false
            }
        }
    },
    required: ["relationships"],
    additionalProperties: false
};

async function extrairRelacionamentos(
    memoriasNovas,
    memoriasDisponiveis = []
) {
    if (
        !Array.isArray(memoriasNovas) ||
        !Array.isArray(memoriasDisponiveis)
    ) {
        return [];
    }

    const novas = memoriasNovas.filter(memoria =>
        memoria &&
        Number.isInteger(Number(memoria.id)) &&
        typeof memoria.content === "string" &&
        memoria.content.trim()
    );

    if (novas.length === 0) {
        return [];
    }

    const idsNovos = new Set(
        novas.map(memoria => Number(memoria.id))
    );

    // seleciona ate 50 memorias anteriores
    const anteriores = memoriasDisponiveis
        .filter(memoria =>
            memoria &&
            Number.isInteger(Number(memoria.id)) &&
            typeof memoria.content === "string" &&
            !idsNovos.has(Number(memoria.id))
        )
        .slice(0, 50);

    const universo = [...novas, ...anteriores];

    if (universo.length < 2) {
        return [];
    }

    const idsValidos = new Set(
        universo.map(memoria => Number(memoria.id))
    );

    
const prompt = `
Você é o extrator de relacionamentos de memória do Local AI Agent.

RESPONSABILIDADE:

Identificar conexões semanticamente relevantes entre memórias.

Você receberá:
- Memórias novas.
- Memórias anteriores.
- IDs e conteúdos de cada memória.

Toda relação sugerida deve envolver pelo menos uma memória nova.

TIPOS DE RELACIONAMENTO:

uses:
A memória de origem utiliza o recurso indicado na memória de destino.

part_of:
A memória de origem representa uma parte da memória de destino.

depends_on:
A memória de origem depende da memória de destino.

updates:
A informação de origem atualiza a informação de destino.

replaces:
A informação de origem substitui a informação de destino.

contradicts:
As duas informações apresentam uma contradição relevante
que ainda não foi resolvida.

related_to:
Existe uma conexão direta e relevante que não se encaixa
adequadamente nos outros tipos.

DIREÇÃO:

A origem deve ser escolhida conforme o significado da relação.

Exemplos:

Projeto --uses--> SQLite

Aplicação --depends_on--> Biblioteca

Componente --part_of--> Projeto

Uma relação direcionada não deve ser invertida sem justificativa.

CRITÉRIOS:

- Utilize somente IDs recebidos.
- Toda relação deve envolver pelo menos uma memória nova.
- A origem e o destino devem ser diferentes.
- Verifique o significado das duas memórias.
- A conexão deve ser direta e justificável.
- Prefira tipos específicos em vez de related_to quando possível.
- Não crie relações apenas porque duas memórias têm a mesma categoria.
- Não crie relações apenas porque mencionam a mesma pessoa.
- Não confunda proximidade temática com dependência.
- Não invente relações causais.
- Não crie relações redundantes.
- Não crie relações sem uma justificativa clara.

CONTRADIÇÕES:

Utilize contradicts somente quando as informações realmente
se contradisserem e a contradição ainda não tiver sido resolvida.

Uma correção explícita do usuário não deve ser tratada automaticamente
como duas informações contraditórias que precisam coexistir.

MEMÓRIAS NOVAS:

Priorize as memórias novas.

Não crie relações exclusivamente entre memórias anteriores.

QUANTIDADE:

Retorne somente as relações relevantes.

O limite máximo é de oito sugestões.

É preferível retornar poucas relações corretas do que muitas
relações vagas.

JUSTIFICATIVA:

Cada relação precisa possuir um motivo curto e objetivo.

O motivo deve explicar a conexão usando o significado das memórias.

Não invente informações para justificar uma relação.

FORMATO:

- Utilize os IDs exatamente como recebidos.
- Utilize somente os tipos permitidos pelo esquema.
- Não repita relacionamentos.
- Não produza relações de uma memória para ela mesma.
- Não inclua texto fora do JSON.

Se não houver conexões relevantes, retorne:

{"relationships":[]}

Retorne exclusivamente o JSON definido pelo esquema.
`;

    const dadosEntrada = {
        novas_memorias: novas.map(memoria => ({
            id: Number(memoria.id),
            content: memoria.content,
            category: memoria.category
        })),

        memorias_anteriores: anteriores.map(memoria => ({
            id: Number(memoria.id),
            content: memoria.content,
            category: memoria.category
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

                format: esquemaRelacionamentos,
                stream: false,

                options: {
                    temperature: 0,
                    num_predict: 512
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

    if (!conteudo || !conteudo.trim()) {
        throw new Error(
            "O extrator de relacionamentos retornou uma resposta vazia."
        );
    }

    let resultado;

    try {
        resultado = JSON.parse(conteudo);
    } catch {
        console.error("[Relações] JSON recebido:", conteudo);

        throw new Error(
            "O extrator de relacionamentos retornou JSON inválido."
        );
    }

    if (!Array.isArray(resultado.relationships)) {
        return [];
    }

    const relacionamentosConhecidos = new Set();
    const resultadoFinal = [];

    let descartados = 0;

    for (const relacao of resultado.relationships) {
        if (!relacao) {
            descartados++;
            continue;
        }

        const origem = relacao.source_memory_id;
        const destino = relacao.target_memory_id;
        const tipo = relacao.relation_type;
        const motivo = typeof relacao.reason === "string"
            ? relacao.reason.trim()
            : "";

        if (
            !Number.isInteger(origem) ||
            !Number.isInteger(destino) ||
            origem === destino
        ) {
            descartados++;
            continue;
        }

        // impede IDs inexistentes
        if (
            !idsValidos.has(origem) ||
            !idsValidos.has(destino)
        ) {
            descartados++;
            continue;
        }

        // exige pelo menos uma memoria nova
        if (
            !idsNovos.has(origem) &&
            !idsNovos.has(destino)
        ) {
            descartados++;
            continue;
        }

        if (
            !tiposPermitidos.includes(tipo) ||
            !motivo ||
            motivo.length > 250
        ) {
            descartados++;
            continue;
        }

        // related_to e uma relacao sem direcao semantica
        const idsOrdenados = [origem, destino].sort((a, b) => a - b);

        const chave = tipo === "related_to"
            ? `${idsOrdenados[0]}:${idsOrdenados[1]}:${tipo}`
            : `${origem}:${destino}:${tipo}`;

        if (relacionamentosConhecidos.has(chave)) {
            descartados++;
            continue;
        }

        relacionamentosConhecidos.add(chave);

        resultadoFinal.push({
            source_memory_id: origem,
            target_memory_id: destino,
            relation_type: tipo,
            reason: motivo
        });
    }

    console.log(
        `[Extrator de relações] ${resultadoFinal.length} sugestão(ões) válida(s); ${descartados} descartada(s).`
    );

    return resultadoFinal;
}

module.exports = {
    extrairRelacionamentos
};
