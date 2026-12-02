
const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");

const db = require("../src/database/conexao");

const {
    salvarMemoria,
    buscarMemoria,
    atualizarMemoria
} = require("../src/database/memorias");

const {
    criarSugestaoAtualizacao,
    listarSugestoesAtualizacao,
    aceitarSugestaoAtualizacao,
    rejeitarSugestaoAtualizacao
} = require("../src/database/sugestoes_atualizacoes");

const identificadorTeste = `${process.pid}_${Date.now()}`;
const categoriaTeste = `teste_atualizacao_${identificadorTeste}`;

// prepara o banco para os testes
before(() => {
    db.exec("SAVEPOINT teste_atualizacoes");
});

// desfaz as alteracoes realizadas
after(() => {
    try {
        db.exec("ROLLBACK TO teste_atualizacoes");
        db.exec("RELEASE teste_atualizacoes");
    } finally {
        db.close();
    }
});

// cria uma memoria para utilizar nos testes
async function criarMemoriaTeste() {
    return salvarMemoria(
        `Conteudo original ${identificadorTeste}`,
        categoriaTeste
    );
}

// CREATE
test("deve criar uma sugestao de atualizacao", async () => {
    const memoria = await criarMemoriaTeste();

    const resultado = criarSugestaoAtualizacao(
        memoria.id,
        "Conteudo sugerido.",
        "Informacao corrigida pelo usuario."
    );

    assert.equal(resultado.criada, true);
    assert.ok(resultado.sugestao.id > 0);
    assert.equal(resultado.sugestao.memory_id, memoria.id);
    assert.equal(
        resultado.sugestao.original_content,
        memoria.content
    );
    assert.equal(
        resultado.sugestao.suggested_content,
        "Conteudo sugerido."
    );
});

// CREATE + READ
test("nao deve alterar a memoria ao criar uma sugestao", async () => {
    const memoria = await criarMemoriaTeste();

    criarSugestaoAtualizacao(
        memoria.id,
        "Novo conteudo.",
        "Complementacao."
    );

    const atual = buscarMemoria(memoria.id);

    assert.equal(atual.content, memoria.content);
});

// READ
test("deve listar sugestoes pendentes", async () => {
    const memoria = await criarMemoriaTeste();

    const resultado = criarSugestaoAtualizacao(
        memoria.id,
        "Conteudo atualizado.",
        "Correcao."
    );

    const lista = listarSugestoesAtualizacao();

    const encontrada = lista.find(
        sugestao => sugestao.id === resultado.sugestao.id
    );

    assert.ok(encontrada);
    assert.equal(encontrada.memory_id, memoria.id);
    assert.equal(encontrada.current_content, memoria.content);
    assert.equal(
        encontrada.suggested_content,
        "Conteudo atualizado."
    );
});

// DUPLICACAO
test("nao deve criar duas sugestoes pendentes para a mesma memoria", async () => {
    const memoria = await criarMemoriaTeste();

    const primeira = criarSugestaoAtualizacao(
        memoria.id,
        "Primeira sugestao."
    );

    const segunda = criarSugestaoAtualizacao(
        memoria.id,
        "Segunda sugestao."
    );

    assert.equal(primeira.criada, true);
    assert.equal(segunda.criada, false);

    assert.equal(
        segunda.sugestao.id,
        primeira.sugestao.id
    );
});

// UPDATE
test("deve atualizar a memoria ao aprovar uma sugestao", async () => {
    const memoria = await criarMemoriaTeste();

    const sugestao = criarSugestaoAtualizacao(
        memoria.id,
        "Conteudo aprovado.",
        "Correcao confirmada."
    );

    const resultado = aceitarSugestaoAtualizacao(
        sugestao.sugestao.id
    );

    const atualizada = buscarMemoria(memoria.id);

    assert.equal(resultado.memoriaId, memoria.id);
    assert.equal(
        resultado.conteudoAnterior,
        memoria.content
    );
    assert.equal(
        resultado.conteudoNovo,
        "Conteudo aprovado."
    );

    assert.equal(
        atualizada.content,
        "Conteudo aprovado."
    );

    const pendentes = listarSugestoesAtualizacao();

    assert.equal(
        pendentes.some(item => item.id === sugestao.sugestao.id),
        false
    );
});

// DELETE
test("deve rejeitar uma sugestao sem alterar a memoria", async () => {
    const memoria = await criarMemoriaTeste();

    const sugestao = criarSugestaoAtualizacao(
        memoria.id,
        "Conteudo que sera rejeitado."
    );

    const removida = rejeitarSugestaoAtualizacao(
        sugestao.sugestao.id
    );

    const atual = buscarMemoria(memoria.id);

    assert.equal(removida, true);
    assert.equal(atual.content, memoria.content);

    const pendentes = listarSugestoesAtualizacao();

    assert.equal(
        pendentes.some(item => item.id === sugestao.sugestao.id),
        false
    );
});

// CONCORRENCIA
test("nao deve aprovar uma sugestao se a memoria foi alterada depois", async () => {
    const memoria = await criarMemoriaTeste();

    const sugestao = criarSugestaoAtualizacao(
        memoria.id,
        "Conteudo sugerido."
    );

    await atualizarMemoria(memoria.id, {
        content: "Conteudo alterado manualmente."
    });

    assert.throws(
        () => aceitarSugestaoAtualizacao(sugestao.sugestao.id),
        /A memoria foi alterada/
    );

    const atual = buscarMemoria(memoria.id);

    assert.equal(
        atual.content,
        "Conteudo alterado manualmente."
    );

    // a sugestao continua pendente para revisao
    const pendentes = listarSugestoesAtualizacao();

    assert.ok(
        pendentes.some(item => item.id === sugestao.sugestao.id)
    );
});

// VALIDACAO
test("nao deve criar sugestao para memoria inexistente", () => {
    assert.throws(
        () => criarSugestaoAtualizacao(
            999999999,
            "Conteudo novo."
        ),
        /Memoria nao encontrada/
    );
});

// VALIDACAO
test("nao deve aceitar uma sugestao com conteudo igual ao atual", async () => {
    const memoria = await criarMemoriaTeste();

    assert.throws(
        () => criarSugestaoAtualizacao(
            memoria.id,
            memoria.content
        ),
        /igual ao atual/
    );
});

// DELETE
test("deve retornar false ao rejeitar uma sugestao inexistente", () => {
    const resultado = rejeitarSugestaoAtualizacao(999999999);

    assert.equal(resultado, false);
});
