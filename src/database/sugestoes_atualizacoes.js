const db = require("./conexao");
const { buscarMemoria } = require("./memorias");

// valida um ID
function validarId(id) {
    const numero = Number(id);

    if (!Number.isInteger(numero) || numero <= 0) {
        throw new Error("ID invalido.");
    }

    return numero;
}

// CREATE: cria uma sugestao de atualizacao
function criarSugestaoAtualizacao(id, conteudoSugerido, motivo = null) {
    const memoriaId = validarId(id);

    const memoria = buscarMemoria(memoriaId);

    if (!memoria) {
        throw new Error("Memoria nao encontrada.");
    }

    const novoConteudo = String(conteudoSugerido || "").trim();

    if (!novoConteudo) {
        throw new Error("O conteudo sugerido nao pode estar vazio.");
    }

    if (novoConteudo === memoria.content) {
        throw new Error("O conteudo sugerido e igual ao atual.");
    }

    const motivoFinal = motivo
        ? String(motivo).trim()
        : null;

    // verifica se ja existe uma sugestao para essa memoria
    const existente = db.prepare(`
        SELECT *
        FROM memory_update_suggestions
        WHERE memory_id = ?
    `).get(memoriaId);

    if (existente) {
        return {
            criada: false,
            sugestao: existente
        };
    }

    const resultado = db.prepare(`
        INSERT INTO memory_update_suggestions (
            memory_id,
            original_content,
            suggested_content,
            reason
        )
        VALUES (?, ?, ?, ?)
    `).run(
        memoriaId,
        memoria.content,
        novoConteudo,
        motivoFinal
    );

    return {
        criada: true,
        sugestao: buscarSugestaoAtualizacao(
            Number(resultado.lastInsertRowid)
        )
    };
}

// busca uma sugestao pelo ID
function buscarSugestaoAtualizacao(id) {
    return db.prepare(`
        SELECT
            s.id,
            s.memory_id,
            s.original_content,
            s.suggested_content,
            s.reason,
            s.created_at
        FROM memory_update_suggestions s
        WHERE s.id = ?
    `).get(validarId(id));
}

// READ: lista sugestoes de atualizacao
function listarSugestoesAtualizacao() {
    return db.prepare(`
        SELECT
            s.id,
            s.memory_id,
            s.original_content,
            s.suggested_content,
            s.reason,
            s.created_at,

            m.content AS current_content,
            COALESCE(c.name, m.category, 'geral') AS category,
            m.updated_at AS memory_updated_at

        FROM memory_update_suggestions s

        INNER JOIN memories m
            ON m.id = s.memory_id

        LEFT JOIN memory_categories c
            ON c.id = m.category_id

        ORDER BY s.created_at ASC, s.id ASC
    `).all();
}

// UPDATE: aceita uma sugestao de atualizacao
function aceitarSugestaoAtualizacao(id) {
    const sugestaoId = validarId(id);

    const aceitar = db.transaction(() => {
        const sugestao = buscarSugestaoAtualizacao(sugestaoId);

        if (!sugestao) {
            throw new Error("Sugestao nao encontrada.");
        }

        const memoria = buscarMemoria(sugestao.memory_id);

        if (!memoria) {
            throw new Error("Memoria original nao encontrada.");
        }

        // impede sobrescrever uma memoria alterada depois da sugestao
        if (memoria.content !== sugestao.original_content) {
            throw new Error(
                "A memoria foi alterada desde a criacao da sugestao. Revise a sugestao antes de continuar."
            );
        }

        const resultado = db.prepare(`
            UPDATE memories
            SET
                content = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            AND content = ?
        `).run(
            sugestao.suggested_content,
            sugestao.memory_id,
            sugestao.original_content
        );

        if (resultado.changes !== 1) {
            throw new Error("Nao foi possivel atualizar a memoria.");
        }

        db.prepare(`
            DELETE FROM memory_update_suggestions
            WHERE id = ?
        `).run(sugestaoId);

        return {
            memoriaId: sugestao.memory_id,
            conteudoAnterior: sugestao.original_content,
            conteudoNovo: sugestao.suggested_content
        };
    });

    return aceitar();
}

// DELETE: rejeita uma sugestao de atualizacao
function rejeitarSugestaoAtualizacao(id) {
    const sugestaoId = validarId(id);

    const resultado = db.prepare(`
        DELETE FROM memory_update_suggestions
        WHERE id = ?
    `).run(sugestaoId);

    return resultado.changes > 0;
}

module.exports = {
    criarSugestaoAtualizacao,
    buscarSugestaoAtualizacao,
    listarSugestoesAtualizacao,
    aceitarSugestaoAtualizacao,
    rejeitarSugestaoAtualizacao
};