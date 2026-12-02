
const { test } = require("node:test");
const assert = require("node:assert/strict");

const {
    extrairMemorias
} = require("../src/database/agent/extrator_memorias");

const {
    extrairAtualizacoes
} = require("../src/database/agent/extrator_atualizacoes");

const {
    extrairRelacionamentos
} = require("../src/database/agent/extrator_relacionamentos");

// cria uma resposta simulada do Ollama
function criarRespostaOllama(conteudo, status = 200) {
    return new Response(
        JSON.stringify({
            message: {
                content: typeof conteudo === "string"
                    ? conteudo
                    : JSON.stringify(conteudo)
            }
        }),
        {
            status,
            headers: {
                "Content-Type": "application/json"
            }
        }
    );
}

// substitui o fetch real por uma resposta simulada
function simularOllama(t, conteudo, status = 200) {
    return t.mock.method(
        globalThis,
        "fetch",
        async () => criarRespostaOllama(conteudo, status)
    );
}


// ==========================================
// EXTRATOR DE MEMORIAS
// ==========================================

test("memorias: deve ignorar mensagens que contem somente perguntas", async t => {
    const chamada = t.mock.method(
        globalThis,
        "fetch",
        async () => {
            throw new Error("O fetch nao deveria ser chamado.");
        }
    );

    const resultado = await extrairMemorias(
        ["Como funciona o Node.js?"],
        []
    );

    assert.deepEqual(resultado, []);
    assert.equal(chamada.mock.calls.length, 0);
});

test("memorias: deve extrair uma memoria com evidencia valida", async t => {
    simularOllama(t, {
        memories: [
            {
                content: "O usuario estuda Node.js.",
                category: "estudos",
                source_index: 0,
                evidence: "estudando Node.js"
            }
        ]
    });

    const resultado = await extrairMemorias(
        ["Estou estudando Node.js."],
        []
    );

    assert.equal(resultado.length, 1);
    assert.equal(resultado[0].content, "O usuario estuda Node.js.");
    assert.equal(resultado[0].category, "estudos");
    assert.equal(resultado[0].source_index, 0);
    assert.equal(resultado[0].source_text, "Estou estudando Node.js.");
});

test("memorias: deve rejeitar evidencia que nao existe na mensagem", async t => {
    simularOllama(t, {
        memories: [
            {
                content: "O usuario estuda Node.js.",
                category: "estudos",
                source_index: 0,
                evidence: "estuda Python"
            }
        ]
    });

    const resultado = await extrairMemorias(
        ["Estou estudando Node.js."],
        []
    );

    assert.deepEqual(resultado, []);
});

test("memorias: deve ignorar memorias que ja existem", async t => {
    simularOllama(t, {
        memories: [
            {
                content: "O usuario estuda Node.js.",
                category: "estudos",
                source_index: 0,
                evidence: "estudando Node.js"
            }
        ]
    });

    const resultado = await extrairMemorias(
        ["Estou estudando Node.js."],
        [
            {
                id: 10,
                content: "O usuario estuda Node.js.",
                category: "estudos"
            }
        ]
    );

    assert.deepEqual(resultado, []);
});

test("memorias: deve utilizar a categoria geral quando a categoria for invalida", async t => {
    simularOllama(t, {
        memories: [
            {
                content: "O usuario utiliza uma ferramenta nova.",
                category: "categoria_inexistente",
                source_index: 0,
                evidence: "utiliza uma ferramenta nova"
            }
        ]
    });

    const resultado = await extrairMemorias(
        ["O usuario utiliza uma ferramenta nova."],
        []
    );

    assert.equal(resultado.length, 1);
    assert.equal(resultado[0].category, "geral");
});

test("memorias: deve rejeitar JSON invalido", async t => {
    simularOllama(t, "{ JSON quebrado");

    await assert.rejects(
        () => extrairMemorias(
            ["Estou estudando Node.js."],
            []
        ),
        /JSON invalido/
    );
});

test("memorias: deve identificar erro HTTP do Ollama", async t => {
    simularOllama(t, "Erro interno", 500);

    await assert.rejects(
        () => extrairMemorias(
            ["Estou estudando Node.js."],
            []
        ),
        /Erro HTTP 500/
    );
});

test("memorias: deve rejeitar resposta vazia", async t => {
    simularOllama(t, "");

    await assert.rejects(
        () => extrairMemorias(
            ["Estou estudando Node.js."],
            []
        ),
        /nao retornou conteudo/
    );
});


// ==========================================
// EXTRATOR DE ATUALIZACOES
// ==========================================

test("atualizacoes: deve ignorar analise sem memorias existentes", async t => {
    const chamada = t.mock.method(
        globalThis,
        "fetch",
        async () => {
            throw new Error("O fetch nao deveria ser chamado.");
        }
    );

    const resultado = await extrairAtualizacoes(
        ["Na verdade, prefiro outro nome."],
        []
    );

    assert.deepEqual(resultado, []);
    assert.equal(chamada.mock.calls.length, 0);
});

test("atualizacoes: deve identificar uma correcao", async t => {
    simularOllama(t, {
        updates: [
            {
                memory_id: 12,
                update_type: "correction",
                suggested_content: "Bento e o gato da irma do usuario.",
                source_index: 0,
                evidence: "Bento e o gato da minha irma",
                reason: "O usuario corrigiu a propriedade do gato."
            }
        ]
    });

    const resultado = await extrairAtualizacoes(
        ["Bento e o gato da minha irma."],
        [
            {
                id: 12,
                content: "Bento e o gato do usuario.",
                category: "pessoal"
            }
        ]
    );

    assert.equal(resultado.length, 1);
    assert.equal(resultado[0].memory_id, 12);
    assert.equal(resultado[0].update_type, "correction");

    assert.match(resultado[0].reason, /^Correção:/);

    assert.equal(
        resultado[0].original_content,
        "Bento e o gato do usuario."
    );
});

test("atualizacoes: deve identificar uma complementacao", async t => {
    simularOllama(t, {
        updates: [
            {
                memory_id: 12,
                update_type: "complement",
                suggested_content: "Bento e o gato da irma do usuario. As vezes, ela permite que o usuario cuide dele.",
                source_index: 0,
                evidence: "ela deixa eu cuidar dele",
                reason: "A mensagem complementa a informacao sobre os cuidados."
            }
        ]
    });

    const resultado = await extrairAtualizacoes(
        ["As vezes ela deixa eu cuidar dele."],
        [
            {
                id: 12,
                content: "Bento e o gato da irma do usuario.",
                category: "pessoal"
            }
        ]
    );

    assert.equal(resultado.length, 1);
    assert.equal(resultado[0].update_type, "complement");
    assert.match(resultado[0].reason, /^Complementação:/);
    assert.equal(resultado[0].source_index, 0);
});

test("atualizacoes: deve rejeitar memoria inexistente e evidencia inventada", async t => {
    simularOllama(t, {
        updates: [
            {
                memory_id: 999,
                update_type: "correction",
                suggested_content: "Conteudo novo.",
                source_index: 0,
                evidence: "informacao verdadeira",
                reason: "Correcao."
            },
            {
                memory_id: 12,
                update_type: "correction",
                suggested_content: "Outro conteudo.",
                source_index: 0,
                evidence: "texto que nao existe",
                reason: "Correcao."
            }
        ]
    });

    const resultado = await extrairAtualizacoes(
        ["Bento e o gato da minha irma."],
        [
            {
                id: 12,
                content: "Bento e o gato do usuario.",
                category: "pessoal"
            }
        ]
    );

    assert.deepEqual(resultado, []);
});

test("atualizacoes: deve manter somente a sugestao da mensagem mais recente", async t => {
    simularOllama(t, {
        updates: [
            {
                memory_id: 12,
                update_type: "correction",
                suggested_content: "Bento e o gato da irma do usuario.",
                source_index: 0,
                evidence: "Bento e da minha irma",
                reason: "Primeira correcao."
            },
            {
                memory_id: 12,
                update_type: "complement",
                suggested_content: "Bento e o gato da irma do usuario. O usuario cuida dele.",
                source_index: 1,
                evidence: "eu cuido dele",
                reason: "Complementacao posterior."
            }
        ]
    });

    const resultado = await extrairAtualizacoes(
        [
            "Bento e da minha irma.",
            "As vezes eu cuido dele."
        ],
        [
            {
                id: 12,
                content: "Bento e o gato do usuario.",
                category: "pessoal"
            }
        ]
    );

    assert.equal(resultado.length, 1);
    assert.equal(resultado[0].source_index, 1);
    assert.equal(resultado[0].update_type, "complement");
});

test("atualizacoes: deve ignorar mensagens que contem somente perguntas", async t => {
    const chamada = t.mock.method(
        globalThis,
        "fetch",
        async () => {
            throw new Error("O fetch nao deveria ser chamado.");
        }
    );

    const resultado = await extrairAtualizacoes(
        ["Quem e o dono do Bento?"],
        [
            {
                id: 12,
                content: "Bento e o gato da irma do usuario."
            }
        ]
    );

    assert.deepEqual(resultado, []);
    assert.equal(chamada.mock.calls.length, 0);
});

test("atualizacoes: deve ignorar sugestao igual ao conteudo atual", async t => {
    simularOllama(t, {
        updates: [
            {
                memory_id: 12,
                update_type: "complement",
                suggested_content: "Bento e o gato da irma do usuario.",
                source_index: 0,
                evidence: "Bento e da minha irma",
                reason: "Informacao repetida."
            }
        ]
    });

    const resultado = await extrairAtualizacoes(
        ["Bento e da minha irma."],
        [
            {
                id: 12,
                content: "Bento e o gato da irma do usuario."
            }
        ]
    );

    assert.deepEqual(resultado, []);
});

test("atualizacoes: deve rejeitar JSON invalido", async t => {
    simularOllama(t, "{ JSON quebrado");

    await assert.rejects(
        () => extrairAtualizacoes(
            ["Bento e da minha irma."],
            [
                {
                    id: 12,
                    content: "Bento e do usuario."
                }
            ]
        ),
        /JSON invalido/
    );
});

test("atualizacoes: deve identificar erro HTTP do Ollama", async t => {
    simularOllama(t, "Erro interno", 500);

    await assert.rejects(
        () => extrairAtualizacoes(
            ["Bento e da minha irma."],
            [
                {
                    id: 12,
                    content: "Bento e do usuario."
                }
            ]
        ),
        /Erro HTTP 500/
    );
});

test("atualizacoes: deve rejeitar resposta vazia", async t => {
    simularOllama(t, "");

    await assert.rejects(
        () => extrairAtualizacoes(
            ["Bento e da minha irma."],
            [
                {
                    id: 12,
                    content: "Bento e do usuario."
                }
            ]
        ),
        /nao retornou conteudo/
    );
});


// ==========================================
// EXTRATOR DE RELACIONAMENTOS
// ==========================================

test("relacionamentos: deve ignorar analise sem memorias suficientes", async t => {
    const chamada = t.mock.method(
        globalThis,
        "fetch",
        async () => {
            throw new Error("O fetch nao deveria ser chamado.");
        }
    );

    const resultado = await extrairRelacionamentos(
        [
            {
                id: 10,
                content: "Projeto pessoal."
            }
        ],
        []
    );

    assert.deepEqual(resultado, []);
    assert.equal(chamada.mock.calls.length, 0);
});

test("relacionamentos: deve extrair uma relacao valida", async t => {
    simularOllama(t, {
        relationships: [
            {
                source_memory_id: 10,
                target_memory_id: 20,
                relation_type: "uses",
                reason: "O projeto utiliza SQLite."
            }
        ]
    });

    const resultado = await extrairRelacionamentos(
        [
            {
                id: 10,
                content: "O projeto utiliza SQLite.",
                category: "projetos"
            }
        ],
        [
            {
                id: 10,
                content: "O projeto utiliza SQLite.",
                category: "projetos"
            },
            {
                id: 20,
                content: "SQLite e uma ferramenta de banco de dados.",
                category: "ferramentas"
            }
        ]
    );

    assert.equal(resultado.length, 1);
    assert.equal(resultado[0].source_memory_id, 10);
    assert.equal(resultado[0].target_memory_id, 20);
    assert.equal(resultado[0].relation_type, "uses");
});

test("relacionamentos: deve rejeitar IDs invalidos, relacoes antigas e duplicacoes", async t => {
    simularOllama(t, {
        relationships: [
            {
                source_memory_id: 10,
                target_memory_id: 20,
                relation_type: "related_to",
                reason: "Relacao valida."
            },
            {
                source_memory_id: 20,
                target_memory_id: 10,
                relation_type: "related_to",
                reason: "Duplicacao invertida."
            },
            {
                source_memory_id: 20,
                target_memory_id: 30,
                relation_type: "related_to",
                reason: "Nao envolve memoria nova."
            },
            {
                source_memory_id: 10,
                target_memory_id: 999,
                relation_type: "uses",
                reason: "ID inexistente."
            },
            {
                source_memory_id: 10,
                target_memory_id: 10,
                relation_type: "uses",
                reason: "Mesma memoria."
            },
            {
                source_memory_id: 10,
                target_memory_id: 20,
                relation_type: "tipo_invalido",
                reason: "Tipo nao permitido."
            }
        ]
    });

    const resultado = await extrairRelacionamentos(
        [
            {
                id: 10,
                content: "Projeto utiliza SQLite."
            }
        ],
        [
            {
                id: 10,
                content: "Projeto utiliza SQLite."
            },
            {
                id: 20,
                content: "SQLite e uma tecnologia."
            },
            {
                id: 30,
                content: "Outra memoria antiga."
            }
        ]
    );

    assert.equal(resultado.length, 1);
    assert.equal(resultado[0].source_memory_id, 10);
    assert.equal(resultado[0].target_memory_id, 20);
    assert.equal(resultado[0].relation_type, "related_to");
});

test("relacionamentos: deve preservar a direcao de relacionamentos direcionais", async t => {
    simularOllama(t, {
        relationships: [
            {
                source_memory_id: 10,
                target_memory_id: 20,
                relation_type: "uses",
                reason: "A primeira memoria utiliza a segunda."
            },
            {
                source_memory_id: 20,
                target_memory_id: 10,
                relation_type: "uses",
                reason: "A segunda memoria utiliza a primeira."
            }
        ]
    });

    const resultado = await extrairRelacionamentos(
        [
            {
                id: 10,
                content: "Primeira memoria."
            }
        ],
        [
            {
                id: 10,
                content: "Primeira memoria."
            },
            {
                id: 20,
                content: "Segunda memoria."
            }
        ]
    );

    assert.equal(resultado.length, 2);
});

test("relacionamentos: deve rejeitar JSON invalido", async t => {
    simularOllama(t, "{ JSON quebrado");

    await assert.rejects(
        () => extrairRelacionamentos(
            [
                {
                    id: 10,
                    content: "Projeto utiliza SQLite."
                }
            ],
            [
                {
                    id: 10,
                    content: "Projeto utiliza SQLite."
                },
                {
                    id: 20,
                    content: "SQLite e uma tecnologia."
                }
            ]
        ),
        /JSON inválido/
    );
});

test("relacionamentos: deve identificar erro HTTP do Ollama", async t => {
    simularOllama(t, "Erro interno", 500);

    await assert.rejects(
        () => extrairRelacionamentos(
            [
                {
                    id: 10,
                    content: "Projeto utiliza SQLite."
                }
            ],
            [
                {
                    id: 10,
                    content: "Projeto utiliza SQLite."
                },
                {
                    id: 20,
                    content: "SQLite e uma tecnologia."
                }
            ]
        ),
        /Erro HTTP 500/
    );
});

test("relacionamentos: deve rejeitar resposta vazia", async t => {
    simularOllama(t, "");

    await assert.rejects(
        () => extrairRelacionamentos(
            [
                {
                    id: 10,
                    content: "Projeto utiliza SQLite."
                }
            ],
            [
                {
                    id: 10,
                    content: "Projeto utiliza SQLite."
                },
                {
                    id: 20,
                    content: "SQLite e uma tecnologia."
                }
            ]
        ),
        /resposta vazia/
    );
});
