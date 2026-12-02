
const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");

const db = require("../src/database/conexao");

const {
    salvarMemoria,
    excluirMemoria
} = require("../src/database/memorias");

const {
    criarRelacionamento,
    listarRelacionamentos,
    buscarRelacionamento,
    excluirRelacionamento,

    criarSugestaoRelacionamento,
    listarSugestoesRelacionamento,
    aceitarSugestaoRelacionamento,
    rejeitarSugestaoRelacionamento
} = require("../src/database/relacionamentos");

const identificadorTeste = `${process.pid}_${Date.now()}`;
const categoriaTeste = `teste_relacoes_${identificadorTeste}`;

// prepara o banco para os testes
before(() => {
    db.exec("SAVEPOINT teste_relacionamentos");
});

// desfaz as alteracoes realizadas
after(() => {
    try {
        db.exec("ROLLBACK TO teste_relacionamentos");
        db.exec("RELEASE teste_relacionamentos");
    } finally {
        db.close();
    }
});

// cria uma memoria para utilizar nos testes
async function criarMemoriaTeste(conteudo) {
    return salvarMemoria(
        `${conteudo} ${identificadorTeste}`,
        categoriaTeste
    );
}

// cria duas memorias para testar relacionamentos
async function criarParMemorias() {
    const origem = await criarMemoriaTeste("Memoria de origem");
    const destino = await criarMemoriaTeste("Memoria de destino");

    return {
        origem,
        destino
    };
}

// CREATE

test("deve rejeitar uma sugestao sem criar relacionamento", async () => {
    const { origem, destino } = await criarParMemorias();

    const sugestao = criarSugestaoRelacionamento(
        origem.id,
        destino.id,
        "related_to"
    );

    const removida = rejeitarSugestaoRelacionamento(
        sugestao.id
    );

    assert.equal(removida, true);

    // verifica se a sugestao foi removida
    const pendentes = listarSugestoesRelacionamento();

    assert.equal(
        pendentes.some(item => item.id === sugestao.id),
        false
    );

    // verifica se nenhum relacionamento foi criado
    const relacionamento = db.prepare(`
        SELECT *
        FROM memory_relations
        WHERE source_memory_id = ?
        AND target_memory_id = ?
        AND relation_type = ?
    `).get(
        origem.id,
        destino.id,
        "related_to"
    );

    assert.equal(relacionamento, undefined);

    // a memoria continua sem relacionamentos
    assert.equal(
        listarRelacionamentos(origem.id).length,
        0
    );
});

// DUPLICACAO
test("nao deve duplicar um relacionamento existente", async () => {
    const { origem, destino } = await criarParMemorias();

    const primeiro = criarRelacionamento(
        origem.id,
        destino.id,
        "uses"
    );

    const segundo = criarRelacionamento(
        origem.id,
        destino.id,
        "uses"
    );

    assert.equal(primeiro.criado, true);
    assert.equal(segundo.criado, false);
    assert.equal(segundo.id, primeiro.id);
});

// VALIDACAO
test("nao deve relacionar uma memoria consigo mesma", async () => {
    const memoria = await criarMemoriaTeste("Memoria individual");

    assert.throws(
        () => criarRelacionamento(
            memoria.id,
            memoria.id,
            "related_to"
        ),
        /nao pode se relacionar consigo mesma/
    );
});

// VALIDACAO
test("nao deve criar relacionamento com memorias inexistentes", () => {
    assert.throws(
        () => criarRelacionamento(
            999999998,
            999999999,
            "related_to"
        ),
        /Uma ou ambas as memorias nao existem/
    );
});

// READ
test("deve listar relacionamentos de saida e entrada", async () => {
    const primeira = await criarMemoriaTeste("Primeira memoria");
    const segunda = await criarMemoriaTeste("Segunda memoria");
    const terceira = await criarMemoriaTeste("Terceira memoria");

    const saida = criarRelacionamento(
        primeira.id,
        segunda.id,
        "uses"
    );

    criarRelacionamento(
        terceira.id,
        primeira.id,
        "related_to"
    );

    const lista = listarRelacionamentos(primeira.id);

    assert.equal(lista.length, 2);

    const relacaoSaida = lista.find(
        item => item.id === saida.id
    );

    assert.ok(relacaoSaida);
    assert.equal(relacaoSaida.direction, "saida");
    assert.equal(relacaoSaida.related_memory_id, segunda.id);

    const relacaoEntrada = lista.find(
        item => item.target_memory_id === primeira.id
    );

    assert.ok(relacaoEntrada);
    assert.equal(relacaoEntrada.direction, "entrada");
    assert.equal(relacaoEntrada.related_memory_id, terceira.id);
});

// READ + DELETE
test("deve buscar e excluir um relacionamento", async () => {
    const { origem, destino } = await criarParMemorias();

    const criado = criarRelacionamento(
        origem.id,
        destino.id,
        "related_to"
    );

    const encontrado = buscarRelacionamento(criado.id);

    assert.ok(encontrado);
    assert.equal(encontrado.id, criado.id);

    const removido = excluirRelacionamento(criado.id);

    assert.equal(removido, true);
    assert.equal(buscarRelacionamento(criado.id), undefined);
});

// DELETE
test("deve retornar false ao excluir um relacionamento inexistente", () => {
    const removido = excluirRelacionamento(999999999);

    assert.equal(removido, false);
});

// CREATE + READ
test("deve criar e listar uma sugestao de relacionamento", async () => {
    const { origem, destino } = await criarParMemorias();

    const resultado = criarSugestaoRelacionamento(
        origem.id,
        destino.id,
        "related_to",
        "As duas memorias possuem contexto relacionado."
    );

    assert.ok(resultado.id > 0);
    assert.equal(resultado.criada, true);
    assert.equal(resultado.source_memory_id, origem.id);
    assert.equal(resultado.target_memory_id, destino.id);

    const lista = listarSugestoesRelacionamento();

    const encontrada = lista.find(
        item => item.id === resultado.id
    );

    assert.ok(encontrada);
    assert.equal(
        encontrada.source_content,
        origem.content
    );
    assert.equal(
        encontrada.target_content,
        destino.content
    );
});

// DUPLICACAO
test("nao deve duplicar uma sugestao de relacionamento", async () => {
    const { origem, destino } = await criarParMemorias();

    const primeira = criarSugestaoRelacionamento(
        origem.id,
        destino.id,
        "uses"
    );

    const segunda = criarSugestaoRelacionamento(
        origem.id,
        destino.id,
        "uses"
    );

    assert.equal(primeira.criada, true);
    assert.equal(segunda.criada, false);
    assert.equal(segunda.id, primeira.id);
});

// VALIDACAO
test("nao deve sugerir um relacionamento que ja existe", async () => {
    const { origem, destino } = await criarParMemorias();

    criarRelacionamento(
        origem.id,
        destino.id,
        "uses"
    );

    const resultado = criarSugestaoRelacionamento(
        origem.id,
        destino.id,
        "uses"
    );

    assert.equal(resultado, null);
});

// VALIDACAO
test("nao deve criar sugestao entre uma memoria e ela mesma", async () => {
    const memoria = await criarMemoriaTeste("Memoria individual");

    assert.throws(
        () => criarSugestaoRelacionamento(
            memoria.id,
            memoria.id,
            "related_to"
        ),
        /nao pode se relacionar consigo mesma/
    );
});

// UPDATE
test("deve aceitar uma sugestao e criar o relacionamento", async () => {
    const { origem, destino } = await criarParMemorias();

    const sugestao = criarSugestaoRelacionamento(
        origem.id,
        destino.id,
        "part_of",
        "Uma memoria complementa a outra."
    );

    const resultado = aceitarSugestaoRelacionamento(
        sugestao.id
    );

    assert.ok(resultado);
    assert.equal(resultado.criado, true);
    assert.equal(resultado.sugestao.id, sugestao.id);

    const relacao = buscarRelacionamento(
        resultado.sugestao.id
    );

    const lista = listarRelacionamentos(origem.id);

    const encontrada = lista.find(
        item =>
            item.source_memory_id === origem.id &&
            item.target_memory_id === destino.id
    );

    assert.ok(encontrada);

    const pendentes = listarSugestoesRelacionamento();

    assert.equal(
        pendentes.some(item => item.id === sugestao.id),
        false
    );
});

// UPDATE
test("deve remover a sugestao sem duplicar relacionamento existente", async () => {
    const { origem, destino } = await criarParMemorias();

    const sugestao = criarSugestaoRelacionamento(
        origem.id,
        destino.id,
        "uses"
    );

    criarRelacionamento(
        origem.id,
        destino.id,
        "uses"
    );

    const resultado = aceitarSugestaoRelacionamento(
        sugestao.id
    );

    assert.equal(resultado.criado, false);

    const lista = listarRelacionamentos(origem.id);

    assert.equal(
        lista.filter(
            item =>
                item.source_memory_id === origem.id &&
                item.target_memory_id === destino.id
        ).length,
        1
    );

    const pendentes = listarSugestoesRelacionamento();

    assert.equal(
        pendentes.some(item => item.id === sugestao.id),
        false
    );
});

// DELETE
test("deve rejeitar uma sugestao sem criar relacionamento", async () => {
    const { origem, destino } = await criarParMemorias();

    const sugestao = criarSugestaoRelacionamento(
        origem.id,
        destino.id,
        "related_to"
    );

    const removida = rejeitarSugestaoRelacionamento(
        sugestao.id
    );

    assert.equal(removida, true);
    assert.equal(
        buscarRelacionamento(sugestao.id),
        undefined
    );

    const pendentes = listarSugestoesRelacionamento();

    assert.equal(
        pendentes.some(item => item.id === sugestao.id),
        false
    );

    assert.equal(
        listarRelacionamentos(origem.id).length,
        0
    );
});

// CASCADE
test("deve remover relacionamentos e sugestoes ao excluir uma memoria", async () => {
    const { origem, destino } = await criarParMemorias();

    criarRelacionamento(
        origem.id,
        destino.id,
        "uses"
    );

    criarSugestaoRelacionamento(
        origem.id,
        destino.id,
        "related_to"
    );

    await excluirMemoria(origem.id);

    const relacoes = db.prepare(`
        SELECT *
        FROM memory_relations
        WHERE source_memory_id = ?
        OR target_memory_id = ?
    `).all(origem.id, origem.id);

    const sugestoes = db.prepare(`
        SELECT *
        FROM memory_relation_suggestions
        WHERE source_memory_id = ?
        OR target_memory_id = ?
    `).all(origem.id, origem.id);

    assert.equal(relacoes.length, 0);
    assert.equal(sugestoes.length, 0);
});

// VALIDACAO
test("deve rejeitar a listagem de relacionamentos de memoria inexistente", () => {
    assert.throws(
        () => listarRelacionamentos(999999999),
        /Memoria nao encontrada/
    );
});

// VALIDACAO
test("deve rejeitar um tipo de relacionamento vazio", async () => {
    const { origem, destino } = await criarParMemorias();

    assert.throws(
        () => criarRelacionamento(
            origem.id,
            destino.id,
            ""
        ),
        /Tipo de relacionamento invalido/
    );
});
