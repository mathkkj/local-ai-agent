const Database = require("better-sqlite3");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const pastaDados = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "LocalAI", "data")
    : path.join(os.homedir(), ".local-ai-agent", "data");

fs.mkdirSync(pastaDados, {
    recursive: true
});

const caminhoBanco = path.join(
    pastaDados,
    "local-ai.db"
);

const db = new Database(caminhoBanco);

// configuracoes do sqlite
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");

// cria as tabelas principais
db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation_id INTEGER NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (conversation_id)
            REFERENCES conversations(id)
            ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS memories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        content TEXT NOT NULL,
        category TEXT DEFAULT 'geral',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- categorias dinamicas
    CREATE TABLE IF NOT EXISTS memory_categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE,
        description TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- relacionamentos entre memorias
    CREATE TABLE IF NOT EXISTS memory_relations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        source_memory_id INTEGER NOT NULL,
        target_memory_id INTEGER NOT NULL,

        relation_type TEXT NOT NULL DEFAULT 'related_to',

        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (source_memory_id)
            REFERENCES memories(id)
            ON DELETE CASCADE,

        FOREIGN KEY (target_memory_id)
            REFERENCES memories(id)
            ON DELETE CASCADE,

        CHECK (source_memory_id <> target_memory_id),

        UNIQUE (
            source_memory_id,
            target_memory_id,
            relation_type
        )
    );

        -- sugestoes de relacionamentos aguardando aprovacao
    CREATE TABLE IF NOT EXISTS memory_relation_suggestions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        source_memory_id INTEGER NOT NULL,
        target_memory_id INTEGER NOT NULL,

        relation_type TEXT NOT NULL,
        reason TEXT,

        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (source_memory_id)
            REFERENCES memories(id)
            ON DELETE CASCADE,

        FOREIGN KEY (target_memory_id)
            REFERENCES memories(id)
            ON DELETE CASCADE,

        CHECK (source_memory_id <> target_memory_id),

        UNIQUE (
            source_memory_id,
            target_memory_id,
            relation_type
        )
    );
        -- sugestoes de atualizacoes de memorias aguardando aprovacao
    CREATE TABLE IF NOT EXISTS memory_update_suggestions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        memory_id INTEGER NOT NULL,

        original_content TEXT NOT NULL,
        suggested_content TEXT NOT NULL,

        reason TEXT,

        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (memory_id)
            REFERENCES memories(id)
            ON DELETE CASCADE,

        CHECK (length(trim(suggested_content)) > 0),

        CHECK (original_content <> suggested_content),

        UNIQUE (memory_id)
    );
`);

// verifica se a coluna category_id ja existe
const colunasMemorias = db.pragma("table_info(memories)");

const possuiCategoryId = colunasMemorias.some(
    coluna => coluna.name === "category_id"
);

// adiciona a nova coluna sem apagar a antiga
if (!possuiCategoryId) {
    db.exec(`
        ALTER TABLE memories
        ADD COLUMN category_id INTEGER
        REFERENCES memory_categories(id)
        ON DELETE RESTRICT;
    `);
}

// migra as categorias antigas para a nova tabela
const migrarCategorias = db.transaction(() => {
    const inserirCategoria = db.prepare(`
        INSERT OR IGNORE INTO memory_categories (name)
        VALUES (?)
    `);

    // garante a existencia da categoria geral
    inserirCategoria.run("geral");

    // encontra todas as categorias utilizadas atualmente
    const categoriasAntigas = db.prepare(`
        SELECT DISTINCT
            COALESCE(NULLIF(TRIM(category), ''), 'geral') AS name
        FROM memories
    `).all();

    for (const categoria of categoriasAntigas) {
        inserirCategoria.run(categoria.name);
    }

    // preenche category_id nas memorias antigas
    db.prepare(`
        UPDATE memories
        SET category_id = (
            SELECT id
            FROM memory_categories
            WHERE name = COALESCE(
                NULLIF(TRIM(memories.category), ''),
                'geral'
            ) COLLATE NOCASE
        )
        WHERE category_id IS NULL
    `).run();
});

migrarCategorias();

// cria categorias automaticamente para memorias inseridas
// pelo sistema antigo, que ainda utiliza a coluna category
db.exec(`
    CREATE TRIGGER IF NOT EXISTS trg_memories_category_insert

    AFTER INSERT ON memories

    WHEN NEW.category_id IS NULL

    BEGIN
        INSERT OR IGNORE INTO memory_categories (name)
        VALUES (
            COALESCE(NULLIF(TRIM(NEW.category), ''), 'geral')
        );

        UPDATE memories
        SET category_id = (
            SELECT id
            FROM memory_categories
            WHERE name = COALESCE(
                NULLIF(TRIM(NEW.category), ''),
                'geral'
            ) COLLATE NOCASE
        )
        WHERE id = NEW.id;
    END;
`);

// sincroniza a categoria quando a coluna antiga for alterada
db.exec(`
    CREATE TRIGGER IF NOT EXISTS trg_memories_category_update

    AFTER UPDATE OF category ON memories

    WHEN OLD.category IS NOT NEW.category

    BEGIN
        INSERT OR IGNORE INTO memory_categories (name)
        VALUES (
            COALESCE(NULLIF(TRIM(NEW.category), ''), 'geral')
        );

        UPDATE memories
        SET category_id = (
            SELECT id
            FROM memory_categories
            WHERE name = COALESCE(
                NULLIF(TRIM(NEW.category), ''),
                'geral'
            ) COLLATE NOCASE
        )
        WHERE id = NEW.id;
    END;
`);

// indices para melhorar as consultas
db.exec(`
    CREATE INDEX IF NOT EXISTS idx_messages_conversation
    ON messages(conversation_id);

    CREATE INDEX IF NOT EXISTS idx_update_suggestions_memory
    ON memory_update_suggestions(memory_id);

    CREATE INDEX IF NOT EXISTS idx_memories_category
    ON memories(category);

    CREATE INDEX IF NOT EXISTS idx_memories_category_id
    ON memories(category_id);

    CREATE INDEX IF NOT EXISTS idx_relations_source
    ON memory_relations(source_memory_id);

    CREATE INDEX IF NOT EXISTS idx_relations_target
    ON memory_relations(target_memory_id);

    CREATE INDEX IF NOT EXISTS idx_suggestions_source
    ON memory_relation_suggestions(source_memory_id);

    CREATE INDEX IF NOT EXISTS idx_suggestions_target
    ON memory_relation_suggestions(target_memory_id);
`);

// diagnostico da migracao
const totalCategorias = db.prepare(`
    SELECT COUNT(*) AS total
    FROM memory_categories
`).get().total;

const totalMemoriasSemCategoria = db.prepare(`
    SELECT COUNT(*) AS total
    FROM memories
    WHERE category_id IS NULL
`).get().total;

console.log("Banco SQLite conectado!");
console.log(`Categorias cadastradas: ${totalCategorias}`);
console.log(`Memórias sem categoria: ${totalMemoriasSemCategoria}`);

module.exports = db;
