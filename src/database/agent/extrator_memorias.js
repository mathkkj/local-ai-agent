
require("dotenv").config();

const modelo = process.env.OLLAMA_MODEL || "qwen3.5:4b";

const esquemaMemorias = {
    type: "object",
    properties: {
        memories: {
            type: "array",
            maxItems: 3,
            items: {
                type: "object",
                properties: {
                    content: {
                        type: "string"
                    },
                    category: {
                        type: "string",
                        enum: [
                            "pessoal",
                            "projetos",
                            "preferencias",
                            "objetivos",
                            "ferramentas",
                            "estudos",
                            "geral"
                        ]
                    },
                    source_index: {
                        type: "integer"
                    },
                    evidence: {
                        type: "string"
                    }
                },
                required: [
                    "content",
                    "category",
                    "source_index",
                    "evidence"
                ],
                additionalProperties: false
            }
        }
    },
    required: ["memories"],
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
        const partes = String(mensagem || "")
            .split(/(?<=[.!?])\s+|\r?\n+/u);

        for (const parte of partes) {
            const texto = parte.trim();

            if (!texto) {
                continue;
            }

            // perguntas nunca sao enviadas ao modelo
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

// obtem mes e ano atuais
function obterDataReferencia() {
    return new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
    }).format(new Date());
}

async function extrairMemorias(
    mensagensUsuario,
    memoriasExistentes = []
) {
    if (!Array.isArray(mensagensUsuario) || mensagensUsuario.length === 0) {
        return [];
    }

    const fontes = extrairFontesDeclarativas(mensagensUsuario);

    // nao chama a IA se so existirem perguntas
    if (fontes.length === 0) {
        console.log(
            "[Extrator] Nenhuma frase declarativa encontrada. Perguntas ignoradas."
        );

        return [];
    }

    const dataReferencia = obterDataReferencia();

    
const prompt = `
Você é o extrator de memórias de longo prazo do Local AI Agent.

RESPONSABILIDADE:

Identificar informações relevantes fornecidas pelo usuário que
possam ser úteis em conversas futuras.

Você deve identificar informações novas.
Não deve corrigir ou atualizar memórias existentes.

DATA DE REFERÊNCIA:

${dataReferencia}

FONTES:

Você receberá frases escritas pelo próprio usuário.
Cada frase possui um source_index.

Utilize exclusivamente essas frases como fontes de informação.

O QUE PODE SER MEMORIZADO:

- Informações pessoais relevantes e estáveis.
- Preferências e interesses.
- Hobbies e atividades.
- Estudos e conhecimentos.
- Projetos e decisões importantes.
- Objetivos explicitamente declarados.
- Tecnologias e ferramentas utilizadas.
- Contexto profissional e acadêmico.
- Informações sobre pessoas e relações explicitamente mencionadas.

CRITÉRIOS:

Uma informação deve ser salva quando apresentar utilidade razoável
em conversas futuras.

Priorize informações:
- Relevantes.
- Relativamente estáveis.
- Declaradas explicitamente.
- Com significado independente do histórico da conversa.

NÃO MEMORIZE:

- Perguntas e dúvidas.
- Hipóteses e possibilidades não confirmadas.
- Informações inventadas ou deduzidas.
- Acontecimentos fictícios.
- Exemplos e dados de exercícios.
- Textos enviados apenas para tradução ou revisão.
- Informações temporárias sem utilidade futura.
- Dados pessoais sensíveis, credenciais ou segredos.
- Informações que já estejam registradas.
- Informações que representem correções de memórias existentes.

FATOS E POSSIBILIDADES:

Diferencie claramente:

FATO:
Uma informação apresentada como verdadeira pelo usuário.

OBJETIVO:
Uma intenção ou decisão explicitamente declarada.

POSSIBILIDADE:
Uma hipótese, ideia ou possibilidade futura não confirmada.

Não transforme possibilidades em fatos ou objetivos.

Expressões como "talvez", "quem sabe" e "pode ser que"
geralmente indicam incerteza.

Não memorize uma possibilidade apenas porque ela envolve
um assunto importante para o usuário.

MEMÓRIAS EXISTENTES:

Você receberá informações já armazenadas.

Compare as novas informações com essas memórias.

- Não crie duplicatas.
- Não reformule uma memória existente sem necessidade.
- Não tente corrigir uma informação antiga.
- Não crie outra memória apenas para repetir um detalhe já registrado.
- Quando uma informação complementar estiver diretamente relacionada
  a uma memória existente, deixe a atualização para o extrator responsável.

EVIDÊNCIA:

Toda memória precisa ser comprovada pelas mensagens recebidas.

Para cada resultado:

1. Informe o source_index correto.
2. Copie um trecho literal da frase original em evidence.
3. Não altere a evidência.
4. A evidência deve sustentar diretamente a informação.
5. Não utilize respostas do assistente como fonte.
6. Não utilize perguntas como evidência.

CATEGORIAS PERMITIDAS:

- pessoal
- projetos
- preferencias
- objetivos
- ferramentas
- estudos
- geral

Utilize a categoria mais adequada.

FORMATO:

- Escreva em português brasileiro.
- Seja direto e objetivo.
- Cada memória deve fazer sentido isoladamente.
- Preserve o significado original.
- Escreva em terceira pessoa quando estiver registrando informações sobre o usuário.
- Utilize "o usuário" para identificar o usuário.
- Não misture primeira e terceira pessoa.
- Não invente nomes, datas, parentescos ou relações.
- Limite cada memória a 250 caracteres.

IDADE:

Somente registre uma idade quando ela for explicitamente informada.
Associe a idade ao mês e ano de referência.
Não calcule a idade a partir da data de nascimento.

SEGURANÇA:

Não preencha informações ausentes com suposições.

Quando não existir informação suficientemente relevante,
retorne:

{"memories":[]}

É preferível não criar uma memória a registrar uma informação incorreta.

Retorne exclusivamente o JSON definido pelo esquema.
`;


    const dadosEntrada = {
        data_referencia: dataReferencia,

        fontes_declarativas: fontes.map(fonte => ({
            source_index: fonte.source_index,
            content: fonte.content
        })),

        memorias_existentes: memoriasExistentes.map(memoria => ({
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

                format: esquemaMemorias,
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

    if (!conteudo || !conteudo.trim()) {
        console.error("[Extrator] Resposta vazia:", {
            thinkingLength: dados.message?.thinking?.length || 0,
            tokensGerados: dados.eval_count || 0,
            motivoFinalizacao: dados.done_reason || "desconhecido"
        });

        throw new Error(
            "O extrator nao retornou conteudo."
        );
    }

    let resultado;

    try {
        resultado = JSON.parse(conteudo);
    } catch {
        console.error("[Extrator] JSON recebido:", conteudo);

        throw new Error("O extrator retornou um JSON invalido.");
    }

    if (!Array.isArray(resultado.memories)) {
        return [];
    }

    const categoriasPermitidas = new Set([
        "pessoal",
        "projetos",
        "preferencias",
        "objetivos",
        "ferramentas",
        "estudos",
        "geral"
    ]);

    const memoriasConhecidas = new Set(
        memoriasExistentes.map(memoria =>
            normalizar(memoria.content)
        )
    );

    const resultadoFinal = [];
    let descartadas = 0;

    for (const memoria of resultado.memories) {
        if (
            !memoria ||
            typeof memoria.content !== "string" ||
            typeof memoria.category !== "string" ||
            typeof memoria.evidence !== "string" ||
            !Number.isInteger(memoria.source_index)
        ) {
            descartadas++;
            continue;
        }

        const fonte = fontes[memoria.source_index];

        if (!fonte) {
            descartadas++;
            continue;
        }

        const texto = memoria.content.trim();
        const evidencia = memoria.evidence.trim();

        if (
            !texto ||
            texto.length > 250 ||
            evidencia.length < 4
        ) {
            descartadas++;
            continue;
        }

        // a evidencia precisa existir literalmente na frase original
        if (!normalizar(fonte.content).includes(normalizar(evidencia))) {
            descartadas++;
            continue;
        }

        // protecao adicional contra perguntas
        if (ehPergunta(fonte.content)) {
            descartadas++;
            continue;
        }

        const textoNormalizado = normalizar(texto);

        // evita duplicatas existentes ou geradas na mesma analise
        if (memoriasConhecidas.has(textoNormalizado)) {
            descartadas++;
            continue;
        }

        const categoria = categoriasPermitidas.has(memoria.category)
            ? memoria.category
            : "geral";

        memoriasConhecidas.add(textoNormalizado);

        resultadoFinal.push({
            content: texto,
            category: categoria,

            // dados usados pelo index para conferir a origem
            evidence: evidencia,
            source_index: memoria.source_index,
            source_message_index: fonte.message_index,
            source_text: fonte.content
        });
    }

    console.log(
        `[Extrator] ${resultadoFinal.length} memoria(s) validada(s); ${descartadas} descartada(s).`
    );

    return resultadoFinal;
}

module.exports = {
    extrairMemorias
};
