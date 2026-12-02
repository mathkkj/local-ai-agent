
const db = require("./conexao");

const {
    buscarMemoria
} = require("./memorias");


// valida o id recebido
function validarId(id) {
    const numero = Number(id);

    if (!Number.isInteger(numero) || numero <= 0) {
        throw new Error("ID invalido.");
    }

    return numero;
}

// normaliza o tipo de relacionamento
function normalizarTipo(tipo) {
    if (typeof tipo !== "string") {
        throw new Error("Tipo de relacionamento invalido.");
    }

    const valor = tipo.trim().toLowerCase().replace(/\s+/g, "_");

    if (!valor || valor.length > 50) {
        throw new Error("Tipo de relacionamento invalido.");
    }

    return valor;
}

// verifica se uma memoria existe
function memoriaExiste(id) {
    return db.prepare(`
        SELECT id
        FROM memories
        WHERE id = ?
    `).get(id);
}

// cria um relacionamento
function criarRelacionamento(idOrigem, idDestino, tipo = "related_to") {
    const origem = validarId(idOrigem);
    const destino = validarId(idDestino);
    const tipoNormalizado = normalizarTipo(tipo);

    if (origem === destino) {
        throw new Error("Uma memoria nao pode se relacionar consigo mesma.");
    }

    if (!memoriaExiste(origem) || !memoriaExiste(destino)) {
        throw new Error("Uma ou ambas as memorias nao existem.");
    }

    const resultado = db.prepare(`
        INSERT OR IGNORE INTO memory_relations (
            source_memory_id,
            target_memory_id,
            relation_type
        )
        VALUES (?, ?, ?)
    `).run(origem, destino, tipoNormalizado);

    const relacionamento = db.prepare(`
        SELECT *
        FROM memory_relations
        WHERE source_memory_id = ?
        AND target_memory_id = ?
        AND relation_type = ?
    `).get(origem, destino, tipoNormalizado);

    return {
        ...relacionamento,
        criado: resultado.changes > 0
    };
}

// lista relacionamentos de uma memoria
function listarRelacionamentos(id) {
    const memoriaId = validarId(id);

    if (!memoriaExiste(memoriaId)) {
        throw new Error("Memoria nao encontrada.");
    }

    return db.prepare(`
        SELECT
            r.id,
            r.source_memory_id,
            r.target_memory_id,
            r.relation_type,
            r.created_at,

            CASE
                WHEN r.source_memory_id = ?
                THEN r.target_memory_id
                ELSE r.source_memory_id
            END AS related_memory_id,

            CASE
                WHEN r.source_memory_id = ?
                THEN destino.content
                ELSE origem.content
            END AS related_content,

            CASE
                WHEN r.source_memory_id = ?
                THEN 'saida'
                ELSE 'entrada'
            END AS direction

        FROM memory_relations r

        JOIN memories origem
            ON origem.id = r.source_memory_id

        JOIN memories destino
            ON destino.id = r.target_memory_id

        WHERE r.source_memory_id = ?
           OR r.target_memory_id = ?

        ORDER BY r.id DESC
    `).all(
        memoriaId,
        memoriaId,
        memoriaId,
        memoriaId,
        memoriaId
    );
}

// busca um relacionamento pelo id
function buscarRelacionamento(id) {
    const relacionamentoId = validarId(id);

    return db.prepare(`
        SELECT *
        FROM memory_relations
        WHERE id = ?
    `).get(relacionamentoId);
}

// exclui um relacionamento
function excluirRelacionamento(id) {
    const relacionamentoId = validarId(id);

    const resultado = db.prepare(`
        DELETE FROM memory_relations
        WHERE id = ?
    `).run(relacionamentoId);

    return resultado.changes > 0;
}


// verifica se uma relacao ja existe
function relacaoJaExiste(origem, destino, tipo) {
    const direta = db.prepare(`
        SELECT id
        FROM memory_relations
        WHERE source_memory_id = ?
        AND target_memory_id = ?
        AND relation_type = ?
    `).get(origem, destino, tipo);

    if (direta) {
        return true;
    }

    // related_to nao precisa existir nas duas direcoes
    if (tipo === "related_to") {
        const inversa = db.prepare(`
            SELECT id
            FROM memory_relations
            WHERE source_memory_id = ?
            AND target_memory_id = ?
            AND relation_type = ?
        `).get(destino, origem, tipo);

        return Boolean(inversa);
    }

    return false;
}

// cria uma sugestao de relacionamento
function criarSugestaoRelacionamento(
    idOrigem,
    idDestino,
    tipo,
    motivo = null
) {
    const origem = validarId(idOrigem);
    const destino = validarId(idDestino);
    const tipoNormalizado = normalizarTipo(tipo);

    if (origem === destino) {
        throw new Error("Uma memoria nao pode se relacionar consigo mesma.");
    }

    if (!buscarMemoria(origem) || !buscarMemoria(destino)) {
        throw new Error("Uma ou ambas as memorias nao existem.");
    }

    if (relacaoJaExiste(origem, destino, tipoNormalizado)) {
        return null;
    }

    const motivoNormalizado = typeof motivo === "string"
        ? motivo.trim().slice(0, 250)
        : null;

    const existente = db.prepare(`
        SELECT *
        FROM memory_relation_suggestions
        WHERE source_memory_id = ?
        AND target_memory_id = ?
        AND relation_type = ?
    `).get(origem, destino, tipoNormalizado);

    if (existente) {
        return {
            ...existente,
            criada: false
        };
    }

    const resultado = db.prepare(`
        INSERT OR IGNORE INTO memory_relation_suggestions (
            source_memory_id,
            target_memory_id,
            relation_type,
            reason
        )
        VALUES (?, ?, ?, ?)
    `).run(
        origem,
        destino,
        tipoNormalizado,
        motivoNormalizado
    );

    const sugestao = db.prepare(`
        SELECT *
        FROM memory_relation_suggestions
        WHERE source_memory_id = ?
        AND target_memory_id = ?
        AND relation_type = ?
    `).get(origem, destino, tipoNormalizado);

    if (!sugestao) {
        return null;
    }

    return {
        ...sugestao,
        criada: resultado.changes > 0
    };
}

// lista as sugestoes com o conteudo das memorias
function listarSugestoesRelacionamento() {
    return db.prepare(`
        SELECT
            s.id,
            s.source_memory_id,
            s.target_memory_id,
            s.relation_type,
            s.reason,
            s.created_at,

            origem.content AS source_content,
            destino.content AS target_content

        FROM memory_relation_suggestions s

        JOIN memories origem
            ON origem.id = s.source_memory_id

        JOIN memories destino
            ON destino.id = s.target_memory_id

        ORDER BY s.id DESC
    `).all();
}

// aceita uma sugestao e transforma em relacionamento
function aceitarSugestaoRelacionamento(id) {
    const sugestaoId = validarId(id);

    const transacao = db.transaction(() => {
        const sugestao = db.prepare(`
            SELECT *
            FROM memory_relation_suggestions
            WHERE id = ?
        `).get(sugestaoId);

        if (!sugestao) {
            return null;
        }

        let criado = false;

        if (!relacaoJaExiste(
            sugestao.source_memory_id,
            sugestao.target_memory_id,
            sugestao.relation_type
        )) {
            const resultado = db.prepare(`
                INSERT OR IGNORE INTO memory_relations (
                    source_memory_id,
                    target_memory_id,
                    relation_type
                )
                VALUES (?, ?, ?)
            `).run(
                sugestao.source_memory_id,
                sugestao.target_memory_id,
                sugestao.relation_type
            );

            criado = resultado.changes > 0;
        }

        db.prepare(`
            DELETE FROM memory_relation_suggestions
            WHERE id = ?
        `).run(sugestaoId);

        return {
            sugestao,
            criado
        };
    });

    return transacao();
}

// rejeita uma sugestao
function rejeitarSugestaoRelacionamento(id) {
    const sugestaoId = validarId(id);

    const resultado = db.prepare(`
        DELETE FROM memory_relation_suggestions
        WHERE id = ?
    `).run(sugestaoId);

    return resultado.changes > 0;
}


module.exports = {
    criarRelacionamento,
    listarRelacionamentos,
    buscarRelacionamento,
    excluirRelacionamento,

    criarSugestaoRelacionamento,
    listarSugestoesRelacionamento,
    aceitarSugestaoRelacionamento,
    rejeitarSugestaoRelacionamento
};