
const db = require("../src/database/conexao");

const {
    salvarMemoria,
    buscarMemoria,
    listarMemorias,
    buscarCategoria,
    listarCategorias,
    renomearCategoria,
    excluirCategoria
} = require("../src/database/memorias");

async function testar() {
    try {
        // 1. CREATE: salva uma memoria e cria a categoria automaticamente
        console.log("\n===== 1. CRIAR MEMORIA =====");

        const memoria = await salvarMemoria(
            "Memoria temporaria de teste do CRUD.",
            "animais_teste"
        );

        console.log("Memoria criada:");
        console.log(memoria);

        // 2. READ: confere se a categoria foi criada
        console.log("\n===== 2. CONFERIR CATEGORIA =====");

        const categoria = buscarCategoria("animais_teste");

        console.log("Categoria encontrada:");
        console.log(categoria);

        console.log("\nTodas as categorias:");
        console.log(listarCategorias());

        // 3. READ: lista memorias da categoria
        console.log("\n===== 3. LISTAR MEMORIAS =====");

        const memorias = await listarMemorias(
            50,
            categoria.id
        );

        console.log(memorias);

        // 4. UPDATE: renomeia a categoria
        console.log("\n===== 4. RENOMEAR CATEGORIA =====");

        const categoriaRenomeada = renomearCategoria(
            categoria.id,
            "pets_teste"
        );

        console.log("Categoria renomeada:");
        console.log(categoriaRenomeada);

        console.log("\nMemorias depois da renomeacao:");

        const memoriasRenomeadas = await listarMemorias(
            50,
            categoriaRenomeada.id
        );

        console.log(memoriasRenomeadas);

        // 5. DELETE: exclui categoria e transfere memorias
        console.log("\n===== 5. EXCLUIR CATEGORIA =====");

        const resultado = excluirCategoria(
            categoriaRenomeada.id,
            "geral"
        );

        console.log("Resultado da exclusao:");
        console.log(resultado);

        // confere se a memoria foi transferida
        console.log("\n===== 6. CONFERIR TRANSFERENCIA =====");

        const memoriasGerais = await listarMemorias(
            500,
            "geral"
        );

        const memoriaTransferida = memoriasGerais.find(
            item => item.id === memoria.id
        );

        console.log("Memoria encontrada em geral:");
        console.log(memoriaTransferida || "Memoria nao encontrada.");

        console.log("\n===== TESTE CONCLUIDO =====");

    } catch (erro) {
        console.error("\nErro durante o teste:", erro.message);

    } finally {
        db.close();
    }
}

testar();
