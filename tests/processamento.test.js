
const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");

const db = require("../src/database/conexao");

const {
    criarProcessadorMemorias
} = require("../src/database/agent/processador_memorias");

const {
    salvarMemoria,
    buscarMemoria,
    listarMemorias
} = require("../src/database/memorias");

const {
    criarSugestaoAtualizacao,
    listarSugestoesAtualizacao
} = require("../src/database/sugestoes_atualizacoes");

const {
    listarSugestoesRelacionamento
} = require("../src/database/relacionamentos");

const identificadorTeste = `${process.pid}_${Date.now()}`;
const categoriaTeste = `teste_processamento_${identificadorTeste}`;

before(() => {
    db.exec("SAVEPOINT teste_processamento");
});

after(() => {
    try {
        db.exec("ROLLBACK TO teste_processamento");
        db.exec("RELEASE teste_processamento");
    } finally {
        db.close();
    }
});

// cria um processador com extratores simulados
function criarProcessador(dependencias = {}) {
    return criarProcessadorMemorias({
        listarMemorias,
        extrairAtualizacoes: async () => [],
        criarSugestaoAtualizacao,
        extrairMemorias: async () => [],
        salvarMemoria,
        atualizarListaMemorias: async () => {},
        extrairRelacionamentos: async () => [],
        criarSugestaoRelacionamento:
            require("../src/database/relacionamentos").criarSugestaoRelacionamento,

        logger: {
            log() {},
            error() {}
        },

        ...dependencias
    });
}

// cria uma memoria de teste
async function criarMemoriaTeste(conteudo) {
    return salvarMemoria(conteudo, categoriaTeste);
}

// UPDATE
test("processamento: deve criar sugestao de atualizacao sem alterar a memoria", async () => {
    const memoria = await criarMemoriaTeste(
        "Bento e o gato do usuario."
    );

    const mensagem = "Na verdade, Bento e o gato da minha irma.";

    const processar = criarProcessador({
        extrairAtualizacoes: async () => [
            {
                memory_id: memoria.id,
                suggested_content: "Bento e o gato da irma do usuario.",
                reason: "O usuario corrigiu a propriedade do gato.",
                source_text: mensagem,
                evidence: "Bento e o gato da minha irma",
                source_message_index: 0,
                original_content: memoria.content
            }
        ]
    });

    const resultado = await processar([mensagem]);

    assert.equal(resultado.atualizacoesCriadas, 1);

    const memoriaAtual = buscarMemoria(memoria.id);

    assert.equal(memoriaAtual.content, memoria.content);

    const sugestoes = listarSugestoesAtualizacao();

    assert.ok(
        sugestoes.some(item => item.memory_id === memoria.id)
    );
});

// CREATE
test("processamento: deve salvar uma memoria nova com evidencia valida", async () => {
    const mensagem = "Estou estudando TypeScript.";

    let atualizacoesLista = 0;

    const processar = criarProcessador({
        extrairMemorias: async () => [
            {
                content: "O usuario esta estudando TypeScript.",
                category: "estudos",
                source_message_index: 0,
                source_text: mensagem,
                evidence: "estudando TypeScript"
            }
        ],

        atualizarListaMemorias: async () => {
            atualizacoesLista++;
        }
    });

    const resultado = await processar([mensagem]);

    assert.equal(resultado.memoriasAdicionadas, 1);
    assert.equal(atualizacoesLista, 1);

    const memoriasSalvas = await listarMemorias(500);

    const encontrada = memoriasSalvas.find(
        memoria =>
            memoria.content === "O usuario esta estudando TypeScript."
    );

    assert.ok(encontrada);
});

// VALIDACAO
test("processamento: deve rejeitar memoria com evidencia invalida", async () => {
    const mensagem = "Estou estudando TypeScript.";

    const processar = criarProcessador({
        extrairMemorias: async () => [
            {
                content: "O usuario esta estudando Python.",
                category: "estudos",
                source_message_index: 0,
                source_text: mensagem,
                evidence: "estudando Python"
            }
        ]
    });

    const resultado = await processar([mensagem]);

    assert.equal(resultado.memoriasAdicionadas, 0);
    assert.equal(resultado.memoriasRejeitadas, 1);
});

// RELACIONAMENTOS
test("processamento: deve criar sugestao de relacionamento apos salvar memoria", async () => {
    const memoriaAntiga = await criarMemoriaTeste(
        "SQLite e utilizado como banco de dados."
    );

    const mensagem = "Meu projeto utiliza SQLite.";

    const processar = criarProcessador({
        extrairMemorias: async () => [
            {
                content: "O projeto do usuario utiliza SQLite.",
                category: "projetos",
                source_message_index: 0,
                source_text: mensagem,
                evidence: "projeto utiliza SQLite"
            }
        ],

        extrairRelacionamentos: async (novas, existentes) => {
            assert.equal(novas.length, 1);

            const memoriaNova = novas[0];

            assert.ok(
                existentes.some(item => item.id === memoriaNova.id)
            );

            return [
                {
                    source_memory_id: memoriaNova.id,
                    target_memory_id: memoriaAntiga.id,
                    relation_type: "uses",
                    reason: "O projeto utiliza SQLite."
                }
            ];
        }
    });

    const resultado = await processar([mensagem]);

    assert.equal(resultado.memoriasAdicionadas, 1);
    assert.equal(resultado.relacionamentosCriados, 1);

    const sugestoes = listarSugestoesRelacionamento();

    assert.ok(
        sugestoes.some(
            item =>
                item.target_memory_id === memoriaAntiga.id &&
                item.relation_type === "uses"
        )
    );
});

// EMPTY
test("processamento: nao deve executar extratores sem mensagens", async () => {
    let chamadas = 0;

    const processar = criarProcessador({
        listarMemorias: async () => {
            chamadas++;
            return [];
        }
    });

    const resultado = await processar([]);

    assert.equal(chamadas, 0);
    assert.equal(resultado.memoriasAdicionadas, 0);
    assert.equal(resultado.atualizacoesCriadas, 0);
});
