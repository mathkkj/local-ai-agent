const db = require("./conexao");

// cria uma conversa
async function criarConversa() {
    const resultado = db.prepare(`
        INSERT INTO conversations (title)
        VALUES (?)
    `).run(null);

    return Number(resultado.lastInsertRowid);
}

// recupera a ultima conversa
async function obterUltimaConversa() {
    const conversa = db.prepare(`
        SELECT id
        FROM conversations
        ORDER BY id DESC
        LIMIT 1
    `).get();

    if (!conversa) {
        return await criarConversa();
    }

    return conversa.id;
}

// carrega as mensagens de uma conversa
async function carregarMensagens(conversaId, limite = 20) {
    if (!conversaId) {
        return [];
    }

    const limiteSeguro = Math.max(
        1,
        Math.trunc(Number(limite) || 20)
    );

    return db.prepare(`
        SELECT role, content
        FROM (
            SELECT id, role, content
            FROM messages
            WHERE conversation_id = ?
            ORDER BY id DESC
            LIMIT ?
        )
        ORDER BY id ASC
    `).all(conversaId, limiteSeguro);
}

// salva a pergunta e a resposta
async function salvarTroca(
    conversaId,
    pergunta,
    resposta,
    tituloInicial = null
) {
    const salvar = db.transaction(() => {
        if (!conversaId) {
            throw new Error("ID da conversa inválido.");
        }

        if (tituloInicial) {
            db.prepare(`
                UPDATE conversations
                SET title = ?
                WHERE id = ?
                AND (title IS NULL OR title = '')
            `).run(tituloInicial, conversaId);
        }

        const inserirMensagem = db.prepare(`
            INSERT INTO messages (
                conversation_id,
                role,
                content
            )
            VALUES (?, ?, ?)
        `);

        inserirMensagem.run(
            conversaId,
            "user",
            pergunta
        );

        inserirMensagem.run(
            conversaId,
            "assistant",
            resposta
        );
    });

    salvar();
}

module.exports = {
    criarConversa,
    obterUltimaConversa,
    carregarMensagens,
    salvarTroca
};