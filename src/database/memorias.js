
const db = require("./conexao");

// valida um ID
function validarId(id) {
    const numero = Number(id);

    if (!Number.isInteger(numero) || numero <= 0) {
        throw new Error("ID invalido.");
    }

    return numero;
}

// normaliza nomes de categorias
function normalizarNomeCategoria(nome) {
    const texto = String(nome || "").trim();

    if (!texto) {
        throw new Error("O nome da categoria nao pode estar vazio.");
    }

    if (texto.length > 60) {
        throw new Error("O nome da categoria deve ter ate 60 caracteres.");
    }

    return texto;
}

// busca uma categoria por ID ou nome
function buscarCategoria(identificador) {
    if (typeof identificador === "number") {
        return db.prepare(`
            SELECT *
            FROM memory_categories
            WHERE id = ?
        `).get(validarId(identificador));
    }

    const nome = String(identificador || "").trim();

    if (!nome) {
        return null;
    }

    return db.prepare(`
        SELECT *
        FROM memory_categories
        WHERE name = ? COLLATE NOCASE
    `).get(nome);
}

// cria uma categoria caso ela ainda nao exista
function garantirCategoria(categoria = "geral") {
    let encontrada;

    if (typeof categoria === "number") {
        encontrada = buscarCategoria(categoria);

        if (!encontrada) {
            throw new Error("Categoria nao encontrada.");
        }

        return encontrada;
    }

    const nome = normalizarNomeCategoria(categoria);

    db.prepare(`
        INSERT OR IGNORE INTO memory_categories (name)
        VALUES (?)
    `).run(nome);

    encontrada = buscarCategoria(nome);

    return encontrada;
}

// CREATE: cria uma categoria
function criarCategoria(nome, descricao = null) {
    const categoria = normalizarNomeCategoria(nome);
    const descricaoFinal = descricao
        ? String(descricao).trim()
        : null;

    db.prepare(`
        INSERT OR IGNORE INTO memory_categories (name, description)
        VALUES (?, ?)
    `).run(categoria, descricaoFinal);

    const resultado = buscarCategoria(categoria);

    // adiciona a descricao se a categoria ja existia sem uma
    if (descricaoFinal && !resultado.description) {
        db.prepare(`
            UPDATE memory_categories
            SET description = ?
            WHERE id = ?
        `).run(descricaoFinal, resultado.id);
    }

    return buscarCategoria(resultado.id);
}

// READ: lista categorias e quantidade de memorias
function listarCategorias() {
    return db.prepare(`
        SELECT
            c.id,
            c.name,
            c.description,
            c.created_at,
            COUNT(m.id) AS total_memorias
        FROM memory_categories c

        LEFT JOIN memories m
            ON m.category_id = c.id

        GROUP BY c.id

        ORDER BY c.name COLLATE NOCASE
    `).all();
}

// UPDATE: atualiza uma categoria
function atualizarCategoria(id, dados = {}) {
    const categoriaId = validarId(id);

    const atual = buscarCategoria(categoriaId);

    if (!atual) {
        throw new Error("Categoria nao encontrada.");
    }

    const novoNome = Object.hasOwn(dados, "name")
        ? normalizarNomeCategoria(dados.name)
        : atual.name;

    const novaDescricao = Object.hasOwn(dados, "description")
        ? dados.description
        : atual.description;

    const duplicada = buscarCategoria(novoNome);

    if (duplicada && duplicada.id !== categoriaId) {
        throw new Error("Ja existe uma categoria com esse nome.");
    }

    const atualizar = db.transaction(() => {
        db.prepare(`
            UPDATE memory_categories
            SET
                name = ?,
                description = ?
            WHERE id = ?
        `).run(
            novoNome,
            novaDescricao,
            categoriaId
        );

        // mantem a coluna antiga sincronizada
        db.prepare(`
            UPDATE memories
            SET
                category = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE category_id = ?
        `).run(novoNome, categoriaId);
    });

    atualizar();

    return buscarCategoria(categoriaId);
}

// renomeia uma categoria
function renomearCategoria(id, novoNome) {
    return atualizarCategoria(id, {
        name: novoNome
    });
}

// DELETE: exclui uma categoria
// as memorias sao transferidas para uma categoria de destino
function excluirCategoria(id, categoriaDestino = "geral") {
    const categoriaId = validarId(id);

    const excluir = db.transaction(() => {
        const atual = buscarCategoria(categoriaId);

        if (!atual) {
            throw new Error("Categoria nao encontrada.");
        }

        const destino = garantirCategoria(categoriaDestino);

        if (destino.id === categoriaId) {
            throw new Error(
                "A categoria de destino nao pode ser a mesma que sera excluida."
            );
        }

        // transfere as memorias antes de excluir a categoria
        const resultado = db.prepare(`
            UPDATE memories
            SET
                category = ?,
                category_id = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE category_id = ?
        `).run(
            destino.name,
            destino.id,
            categoriaId
        );

        db.prepare(`
            DELETE FROM memory_categories
            WHERE id = ?
        `).run(categoriaId);

        return {
            id: categoriaId,
            nome: atual.name,
            memoriasTransferidas: resultado.changes
        };
    });

    return excluir();
}

// busca uma memoria por ID
function buscarMemoria(id) {
    return db.prepare(`
        SELECT
            m.id,
            m.content,
            COALESCE(c.name, m.category, 'geral') AS category,
            m.category_id,
            m.created_at,
            m.updated_at

        FROM memories m

        LEFT JOIN memory_categories c
            ON c.id = m.category_id

        WHERE m.id = ?
    `).get(validarId(id));
}

// CREATE: salva uma memoria
async function salvarMemoria(conteudo, categoria = "geral") {
    const texto = String(conteudo || "").trim();

    if (!texto) {
        throw new Error("A memoria nao pode estar vazia.");
    }

    const salvar = db.transaction(() => {
        const categoriaFinal = garantirCategoria(categoria);

        const resultado = db.prepare(`
            INSERT INTO memories (
                content,
                category,
                category_id
            )
            VALUES (?, ?, ?)
        `).run(
            texto,
            categoriaFinal.name,
            categoriaFinal.id
        );

        return buscarMemoria(Number(resultado.lastInsertRowid));
    });

    return salvar();
}

// READ: lista memorias
async function listarMemorias(limite = 20, categoria = null) {
    const limiteSeguro = Math.max(
        1,
        Math.trunc(Number(limite) || 20)
    );

    if (categoria !== null) {
        const categoriaEncontrada = buscarCategoria(categoria);

        if (!categoriaEncontrada) {
            return [];
        }

        return db.prepare(`
            SELECT
                m.id,
                m.content,
                c.name AS category,
                m.category_id,
                m.created_at,
                m.updated_at

            FROM memories m

            INNER JOIN memory_categories c
                ON c.id = m.category_id

            WHERE m.category_id = ?

            ORDER BY m.updated_at DESC, m.id DESC
            LIMIT ?
        `).all(
            categoriaEncontrada.id,
            limiteSeguro
        );
    }

    return db.prepare(`
        SELECT
            m.id,
            m.content,
            COALESCE(c.name, m.category, 'geral') AS category,
            m.category_id,
            m.created_at,
            m.updated_at

        FROM memories m

        LEFT JOIN memory_categories c
            ON c.id = m.category_id

        ORDER BY m.updated_at DESC, m.id DESC
        LIMIT ?
    `).all(limiteSeguro);
}

// UPDATE: atualiza uma memoria
async function atualizarMemoria(id, dados = {}) {
    const memoriaId = validarId(id);
    const atual = buscarMemoria(memoriaId);

    if (!atual) {
        throw new Error("Memoria nao encontrada.");
    }

    const novoConteudo = Object.hasOwn(dados, "content")
        ? String(dados.content || "").trim()
        : atual.content;

    const categoriaInformada = Object.hasOwn(dados, "category")
        ? dados.category
        : atual.category_id;

    if (!novoConteudo) {
        throw new Error("A memoria nao pode estar vazia.");
    }

    const atualizar = db.transaction(() => {
        const categoriaFinal = garantirCategoria(categoriaInformada);

        db.prepare(`
            UPDATE memories
            SET
                content = ?,
                category = ?,
                category_id = ?,
                updated_at = CURRENT_TIMESTAMP

            WHERE id = ?
        `).run(
            novoConteudo,
            categoriaFinal.name,
            categoriaFinal.id,
            memoriaId
        );

        return buscarMemoria(memoriaId);
    });

    return atualizar();
}

// DELETE: exclui uma memoria
async function excluirMemoria(id) {
    const memoriaId = validarId(id);

    const resultado = db.prepare(`
        DELETE FROM memories
        WHERE id = ?
    `).run(memoriaId);

    return resultado.changes > 0;
}

module.exports = {
    salvarMemoria,
    buscarMemoria,
    listarMemorias,
    atualizarMemoria,
    excluirMemoria,

    criarCategoria,
    buscarCategoria,
    listarCategorias,
    atualizarCategoria,
    renomearCategoria,
    excluirCategoria
};
