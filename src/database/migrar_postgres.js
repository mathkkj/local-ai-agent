require("dotenv").config();

const { Pool } = require("pg");
const db = require("./conexao");

// conexao com o postgres antigo
const postgres = new Pool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "local_ai_agent"
});

// converte datas para texto
function converterData(data) {
    if (data instanceof Date) {
        return data.toISOString();
    }

    if (data) {
        return String(data);
    }

    return new Date().toISOString();
}

async function migrar() {
    try {
        console.log("\nIniciando migração...\n");

        // verifica se o sqlite ja possui dados
        const existentes = db.prepare(`
            SELECT
                (SELECT COUNT(*) FROM conversations) AS conversas,
                (SELECT COUNT(*) FROM messages) AS mensagens,
                (SELECT COUNT(*) FROM memories) AS memorias
        `).get();

        const totalExistente =
            existentes.conversas +
            existentes.mensagens +
            existentes.memorias;

        if (totalExistente > 0) {
            throw new Error(
                "O SQLite já possui dados. Migração cancelada para evitar duplicações."
            );
        }

        // busca os dados do postgres
        const [conversas, mensagens, memorias] = await Promise.all([
            postgres.query(`
                SELECT id, title, created_at
                FROM conversations
                ORDER BY id
            `),

            postgres.query(`
                SELECT id, conversation_id, role, content, created_at
                FROM messages
                ORDER BY id
            `),

            postgres.query(`
                SELECT id, content, category, created_at, updated_at
                FROM memories
                ORDER BY id
            `)
        ]);

        // prepara as insercoes
        const inserirConversa = db.prepare(`
            INSERT INTO conversations (id, title, created_at)
            VALUES (?, ?, ?)
        `);

        const inserirMensagem = db.prepare(`
            INSERT INTO messages (
                id,
                conversation_id,
                role,
                content,
                created_at
            )
            VALUES (?, ?, ?, ?, ?)
        `);

        const inserirMemoria = db.prepare(`
            INSERT INTO memories (
                id,
                content,
                category,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, ?)
        `);

        // executa tudo em uma transacao
        const migrarDados = db.transaction(() => {
            for (const conversa of conversas.rows) {
                inserirConversa.run(
                    Number(conversa.id),
                    conversa.title,
                    converterData(conversa.created_at)
                );
            }

            for (const mensagem of mensagens.rows) {
                inserirMensagem.run(
                    Number(mensagem.id),
                    Number(mensagem.conversation_id),
                    mensagem.role,
                    mensagem.content,
                    converterData(mensagem.created_at)
                );
            }

            for (const memoria of memorias.rows) {
                inserirMemoria.run(
                    Number(memoria.id),
                    memoria.content,
                    memoria.category || "geral",
                    converterData(memoria.created_at),
                    converterData(memoria.updated_at)
                );
            }
        });

        migrarDados();

        console.log("Migração concluída!\n");

        console.log("Dados transferidos:");
        console.log("Conversas:", conversas.rows.length);
        console.log("Mensagens:", mensagens.rows.length);
        console.log("Memórias:", memorias.rows.length);

    } finally {
        await postgres.end();
        db.close();
    }
}

migrar().catch(erro => {
    console.error("\nErro na migração:", erro.message);
    process.exitCode = 1;
});