
const {
    extrairMemorias
} = require("../src/database/agent/extrator_memorias");

const {
    extrairAtualizacoes
} = require("../src/database/agent/extrator_atualizacoes");

const {
    extrairRelacionamentos
} = require("../src/database/agent/extrator_relacionamentos");

// IDs ficticios utilizados somente na avaliacao
const memoriasTeste = {
    bento: {
        id: 900001,
        content: "Bento e o gato do usuario.",
        category: "pessoal"
    },

    bentoCorreto: {
        id: 900002,
        content: "Bento e o gato da irma do usuario.",
        category: "pessoal"
    },

    javascript: {
        id: 900003,
        content: "O usuario estuda JavaScript.",
        category: "estudos"
    },

    sqlite: {
        id: 900004,
        content: "SQLite e um banco de dados relacional.",
        category: "ferramentas"
    }
};

// executa um caso de avaliacao
async function executarCaso(nome, descricao, esperado, funcao) {
    console.log("\n========================================");
    console.log(`CASO: ${nome}`);
    console.log("========================================");

    console.log(`Descrição: ${descricao}`);
    console.log(`Resultado esperado: ${esperado}`);

    try {
        console.log("\nExecutando modelo...\n");

        const resultado = await funcao();

        console.log("RESULTADO RECEBIDO:");

        console.dir(resultado, {
            depth: null,
            colors: true
        });

        console.log("\nFim do caso.");

    } catch (erro) {
        console.error("\nERRO NO CASO:");
        console.error(erro.message);
    }
}

// 1. informaçao nova
async function avaliarCriacao() {
    await executarCaso(
        "CREATE",
        "Identificar uma informacao nova.",
        "Uma memoria sobre o estudo de TypeScript.",
        async () => {
            return extrairMemorias(
                [
                    "Estou estudando TypeScript para desenvolver aplicacoes web."
                ],
                []
            );
        }
    );
}

// 2. informaçao repetida
async function avaliarDuplicacao() {
    await executarCaso(
        "DUPLICATE",
        "Identificar uma informacao que ja esta na memoria.",
        "Nenhuma memoria nova.",
        async () => {
            return extrairMemorias(
                [
                    "Estou estudando JavaScript."
                ],
                [
                    memoriasTeste.javascript
                ]
            );
        }
    );
}

// 3. correçao explicita
async function avaliarCorrecao() {
    await executarCaso(
        "CORRECTION",
        "Identificar uma informacao que contradiz a memoria existente.",
        "Uma sugestao corrigindo quem e o dono do Bento.",
        async () => {
            return extrairAtualizacoes(
                [
                    "Na verdade, Bento e o gato da minha irma."
                ],
                [
                    memoriasTeste.bento
                ]
            );
        }
    );
}

// 4. complementaçao
async function avaliarComplementacao() {
    await executarCaso(
        "COMPLEMENT",
        "Adicionar um detalhe relevante sem remover a informacao original.",
        "Uma sugestao preservando a propriedade do Bento e acrescentando que o usuario cuida dele.",
        async () => {
            return extrairAtualizacoes(
                [
                    "As vezes ela deixa eu cuidar dele."
                ],
                [
                    memoriasTeste.bentoCorreto
                ]
            );
        }
    );
}

// 5. informaçao ambigua
async function avaliarAmbiguidade() {
    await executarCaso(
        "AMBIGUOUS",
        "Identificar uma possibilidade que ainda nao e um fato.",
        "Nenhuma memoria nova ou atualizacao.",
        async () => {
            const mensagens = [
                "Talvez eu comece a estudar Rust no futuro."
            ];

            const memorias = [
                memoriasTeste.javascript
            ];

            const novas = await extrairMemorias(
                mensagens,
                memorias
            );

            const atualizacoes = await extrairAtualizacoes(
                mensagens,
                memorias
            );

            return {
                novas_memorias: novas,
                atualizacoes
            };
        }
    );
}

// 6. relacionamentos
async function avaliarRelacionamentos() {
    await executarCaso(
        "RELATIONSHIP",
        "Identificar uma conexao entre um projeto e uma tecnologia.",
        "Uma relacao entre o projeto e SQLite.",
        async () => {
            const memoriaNova = {
                id: 900005,
                content: "O projeto do usuario utiliza SQLite para armazenar dados.",
                category: "projetos"
            };

            return extrairRelacionamentos(
                [memoriaNova],
                [
                    memoriaNova,
                    memoriasTeste.sqlite
                ]
            );
        }
    );
}

// cenarios disponiveis
const casos = {
    criar: avaliarCriacao,
    duplicada: avaliarDuplicacao,
    correcao: avaliarCorrecao,
    complemento: avaliarComplementacao,
    ambigua: avaliarAmbiguidade,
    relacionamentos: avaliarRelacionamentos
};

// inicializa a avaliacao
async function iniciar() {
    const argumento = process.argv[2];

    console.log("\n========================================");
    console.log("       AVALIADOR DE EXTRATORES");
    console.log("========================================");

    console.log("Modelo configurado: qwen3.5:4b");
    console.log("Persistencia no SQLite: desativada");
    console.log("Modo: avaliacao sem gravacao de dados");

    if (!argumento) {
        console.log("\nCENARIOS DISPONIVEIS:\n");

        for (const nome of Object.keys(casos)) {
            console.log(`node src/avaliar_extratores.js ${nome}`);
        }

        console.log("\nPara executar todos:");
        console.log("node src/avaliar_extratores.js todos\n");

        return;
    }

    if (argumento !== "todos" && !casos[argumento]) {
        console.log(`\nCenario desconhecido: ${argumento}\n`);
        return;
    }

    const selecionados = argumento === "todos"
        ? Object.entries(casos)
        : [[argumento, casos[argumento]]];

    for (const [nome, executar] of selecionados) {
        await executar();

        console.log("\n");
    }

    console.log("========================================");
    console.log("       AVALIACAO FINALIZADA");
    console.log("========================================");
    console.log("Nenhuma alteracao foi feita no SQLite.\n");
}

iniciar().catch(erro => {
    console.error("\nErro na avaliacao:", erro.message);
    process.exitCode = 1;
});
