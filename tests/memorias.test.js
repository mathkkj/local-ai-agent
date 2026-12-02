
const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");

const db = require("../src/database/conexao");

const {
    salvarMemoria,
    buscarMemoria,
    listarMemorias,
    atualizarMemoria,
    excluirMemoria
} = require("../src/database/memorias");

// identificador exclusivo para os testes
const identificadorTeste = `${process.pid}_${Date.now()}`;

const categoriaTeste = `teste_${identificadorTeste}`;
const categoriaNova = `teste_nova_${identificadorTeste}`;

// inicia uma transacao para os testes
before(() => {
    db.exec("SAVEPOINT teste_memorias");
});

// desfaz todas as alteracoes feitas pelos testes
after(() => {
    try {
        db.exec("ROLLBACK TO teste_memorias");
        db.exec("RELEASE teste_memorias");
    } finally {
        db.close();
    }
});

// CREATE + READ
test("deve criar e buscar uma memoria", async () => {
    const memoria = await salvarMemoria(
        "Memoria criada pelo teste automatizado.",
        categoriaTeste
    );

    assert.ok(memoria.id > 0);

    const encontrada = buscarMemoria(memoria.id);

    assert.ok(encontrada);
    assert.equal(encontrada.content, "Memoria criada pelo teste automatizado.");
    assert.equal(encontrada.category, categoriaTeste);
});

// READ
test("deve listar memorias por categoria", async () => {
    const memoria = await salvarMemoria(
        "Memoria para testar listagem.",
        categoriaTeste
    );

    const lista = await listarMemorias(100, categoriaTeste);

    const encontrada = lista.find(
        item => item.id === memoria.id
    );

    assert.ok(encontrada);
    assert.equal(encontrada.category, categoriaTeste);
});

// UPDATE
test("deve atualizar o conteudo de uma memoria", async () => {
    const memoria = await salvarMemoria(
        "Conteudo antigo.",
        categoriaTeste
    );

    const atualizada = await atualizarMemoria(memoria.id, {
        content: "Conteudo atualizado."
    });

    assert.equal(
        atualizada.content,
        "Conteudo atualizado."
    );

    assert.equal(atualizada.id, memoria.id);
});

// UPDATE
test("deve alterar a categoria de uma memoria", async () => {
    const memoria = await salvarMemoria(
        "Memoria para testar categorias.",
        categoriaTeste
    );

    const atualizada = await atualizarMemoria(memoria.id, {
        category: categoriaNova
    });

    assert.equal(atualizada.category, categoriaNova);
});

// DELETE
test("deve excluir uma memoria", async () => {
    const memoria = await salvarMemoria(
        "Memoria que sera excluida.",
        categoriaTeste
    );

    const removida = await excluirMemoria(memoria.id);

    assert.equal(removida, true);
    assert.equal(buscarMemoria(memoria.id), undefined);
});

// DELETE
test("deve retornar false ao excluir uma memoria inexistente", async () => {
    const removida = await excluirMemoria(999999999);

    assert.equal(removida, false);
});

// VALIDACAO
test("nao deve aceitar um ID invalido na busca", () => {
    assert.throws(
        () => buscarMemoria(0),
        /ID invalido/
    );
});
