
const {
    criarConversa
} = require("./database/historico");

const {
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
    excluirCategoria,

} = require("./database/memorias");

const {
    criarRelacionamento,
    listarRelacionamentos,
    excluirRelacionamento,

    listarSugestoesRelacionamento,
    aceitarSugestaoRelacionamento,
    rejeitarSugestaoRelacionamento
} = require("./database/relacionamentos");

const {
    listarSugestoesAtualizacao,
    aceitarSugestaoAtualizacao,
    rejeitarSugestaoAtualizacao
} = require("./database/sugestoes_atualizacoes");

// executa os comandos do agente
async function executarComando(entrada, contexto) {
    const {
        mensagens,
        mensagensParaAnalise,
        analisarMemoriasAutomaticamente,
        atualizarListaMemorias,
        definirConversaId
    } = contexto;

    const comando = entrada.trim().split(/\s+/)[0].toLowerCase();

    // inicia uma nova conversa
    if (comando === "/nova") {
        // processa mensagens que ainda aguardam analise
        if (mensagensParaAnalise.length > 0) {
            const lote = mensagensParaAnalise.splice(0);

            try {
                await analisarMemoriasAutomaticamente(lote);
            } catch (erro) {
                console.error("[Memória] Erro:", erro.message);
            }
        }

        const novoId = await criarConversa();

        definirConversaId(novoId);

        mensagens.splice(1);

        console.log("\nNova conversa iniciada!\n");

        return true;
    }

    // salva uma memoria manualmente
    if (comando === "/lembrar") {
        const texto = entrada.slice("/lembrar".length).trim();
        const separador = texto.indexOf("|");

        let categoria = "geral";
        let conteudo = texto;

        if (separador !== -1) {
            categoria = texto.slice(0, separador).trim() || "geral";
            conteudo = texto.slice(separador + 1).trim();
        }

        if (!conteudo) {
            console.log("\nUso: /lembrar categoria | informação\n");
            return true;
        }

        const memoria = await salvarMemoria(conteudo, categoria);

        await atualizarListaMemorias();

        console.log(`\nMemória salva! ID: ${memoria.id}`);
        console.log(`Categoria: ${memoria.category}\n`);

        return true;
    }

    // lista as memorias
    if (comando === "/memorias" || comando === "/memoria") {
        const lista = await listarMemorias(50);

        console.log("\n======= MEMÓRIAS =======\n");

        if (lista.length === 0) {
            console.log("Nenhuma memória cadastrada.");
        }

        for (const memoria of lista) {
            console.log(`[${memoria.id}] (${memoria.category})`);
            console.log(memoria.content);
            console.log("");
        }

        return true;
    }

    // consulta uma memoria pelo ID
    if (comando === "/vermemoria") {
        const id = entrada.slice("/vermemoria".length).trim();

        if (!/^\d+$/.test(id)) {
            console.log("\nUso: /vermemoria ID\n");
            return true;
        }

        const memoria = buscarMemoria(Number(id));

        if (!memoria) {
            console.log("\nMemória não encontrada.\n");
            return true;
        }

        console.log("\n======= MEMÓRIA =======\n");
        console.log(`ID: ${memoria.id}`);
        console.log(`Categoria: ${memoria.category}`);
        console.log(`Conteúdo: ${memoria.content}`);
        console.log(`Criada em: ${memoria.created_at}`);
        console.log(`Atualizada em: ${memoria.updated_at}\n`);

        return true;
    }

    // atualiza o conteudo de uma memoria
    if (comando === "/atualizarmemoria") {
        const argumentos = entrada.slice("/atualizarmemoria".length).trim();
        const separador = argumentos.indexOf("|");

        if (separador === -1) {
            console.log("\nUso: /atualizarmemoria ID | novo conteúdo\n");
            return true;
        }

        const id = argumentos.slice(0, separador).trim();
        const conteudo = argumentos.slice(separador + 1).trim();

        if (!/^\d+$/.test(id) || !conteudo) {
            console.log("\nUso: /atualizarmemoria ID | novo conteúdo\n");
            return true;
        }

        const memoria = await atualizarMemoria(Number(id), {
            content: conteudo
        });

        await atualizarListaMemorias();

        console.log(`\nMemória ${memoria.id} atualizada!\n`);

        return true;
    }

    // altera a categoria de uma memoria
    if (comando === "/movermemoria") {
        const argumentos = entrada.slice("/movermemoria".length).trim();
        const separador = argumentos.indexOf("|");

        if (separador === -1) {
            console.log("\nUso: /movermemoria ID | categoria\n");
            return true;
        }

        const id = argumentos.slice(0, separador).trim();
        const categoria = argumentos.slice(separador + 1).trim();

        if (!/^\d+$/.test(id) || !categoria) {
            console.log("\nUso: /movermemoria ID | categoria\n");
            return true;
        }

        const memoria = await atualizarMemoria(Number(id), {
            category: categoria
        });

        await atualizarListaMemorias();

        console.log(
            `\nMemória ${memoria.id} movida para ${memoria.category}!\n`
        );

        return true;
    }

    // lista as categorias
    if (comando === "/categorias") {
        const categorias = listarCategorias();

        console.log("\n======= CATEGORIAS =======\n");

        for (const categoria of categorias) {
            console.log(`[${categoria.id}] ${categoria.name}`);
            console.log(`Memórias: ${categoria.total_memorias}`);
            console.log(`Descrição: ${categoria.description || "Sem descrição"}`);
            console.log("");
        }

        if (categorias.length === 0) {
            console.log("Nenhuma categoria cadastrada.\n");
        }

        return true;
    }

    // cria uma categoria
    if (comando === "/novacategoria") {
        const argumentos = entrada.slice("/novacategoria".length).trim();
        const separador = argumentos.indexOf("|");

        const nome = separador === -1
            ? argumentos
            : argumentos.slice(0, separador).trim();

        const descricao = separador === -1
            ? null
            : argumentos.slice(separador + 1).trim();

        if (!nome) {
            console.log("\nUso: /novacategoria nome | descrição\n");
            return true;
        }

        const categoria = criarCategoria(nome, descricao);

        console.log("\nCategoria disponível!");
        console.log(`ID: ${categoria.id}`);
        console.log(`Nome: ${categoria.name}\n`);

        return true;
    }

    // consulta uma categoria
    if (comando === "/vercategoria") {
        const identificador = entrada.slice("/vercategoria".length).trim();

        if (!identificador) {
            console.log("\nUso: /vercategoria ID ou nome\n");
            return true;
        }

        const categoria = /^\d+$/.test(identificador)
            ? buscarCategoria(Number(identificador))
            : buscarCategoria(identificador);

        if (!categoria) {
            console.log("\nCategoria não encontrada.\n");
            return true;
        }

        const lista = await listarMemorias(100, categoria.id);

        console.log(`\n======= ${categoria.name.toUpperCase()} =======\n`);
        console.log(`ID: ${categoria.id}`);
        console.log(`Descrição: ${categoria.description || "Sem descrição"}`);
        console.log(`Total de memórias: ${lista.length}\n`);

        for (const memoria of lista) {
            console.log(`[${memoria.id}] ${memoria.content}`);
            console.log("");
        }

        return true;
    }

    // renomeia uma categoria
    if (comando === "/renomearcategoria") {
        const argumentos = entrada.slice("/renomearcategoria".length).trim();
        const separador = argumentos.indexOf("|");

        if (separador === -1) {
            console.log("\nUso: /renomearcategoria ID | novo nome\n");
            return true;
        }

        const id = argumentos.slice(0, separador).trim();
        const nome = argumentos.slice(separador + 1).trim();

        if (!/^\d+$/.test(id) || !nome) {
            console.log("\nUso: /renomearcategoria ID | novo nome\n");
            return true;
        }

        const categoria = renomearCategoria(Number(id), nome);

        await atualizarListaMemorias();

        console.log(`\nCategoria renomeada para ${categoria.name}!\n`);

        return true;
    }

    // altera a descricao de uma categoria
    if (comando === "/descricaocategoria") {
        const argumentos = entrada.slice("/descricaocategoria".length).trim();
        const separador = argumentos.indexOf("|");

        if (separador === -1) {
            console.log("\nUso: /descricaocategoria ID | nova descrição\n");
            return true;
        }

        const id = argumentos.slice(0, separador).trim();
        const descricao = argumentos.slice(separador + 1).trim();

        if (!/^\d+$/.test(id)) {
            console.log("\nUso: /descricaocategoria ID | nova descrição\n");
            return true;
        }

        const categoria = atualizarCategoria(Number(id), {
            description: descricao || null
        });

        console.log(
            `\nDescrição da categoria ${categoria.name} atualizada!\n`
        );

        return true;
    }

    // exclui uma categoria transferindo suas memorias
    if (comando === "/excluircategoria") {
        const argumentos = entrada.slice("/excluircategoria".length).trim();
        const separador = argumentos.indexOf("|");

        const id = separador === -1
            ? argumentos
            : argumentos.slice(0, separador).trim();

        const destino = separador === -1
            ? "geral"
            : argumentos.slice(separador + 1).trim();

        if (!/^\d+$/.test(id) || (separador !== -1 && !destino)) {
            console.log("\nUso: /excluircategoria ID | categoria de destino\n");
            return true;
        }

        const categoria = buscarCategoria(Number(id));

        if (!categoria) {
            console.log("\nCategoria não encontrada.\n");
            return true;
        }

        if (categoria.name.toLowerCase() === "geral") {
            console.log(
                "\nA categoria geral não pode ser excluída por esse comando.\n"
            );

            return true;
        }

        const resultado = excluirCategoria(Number(id), destino);

        await atualizarListaMemorias();

        console.log(`\nCategoria ${resultado.nome} excluída!`);
        console.log(`Memórias transferidas: ${resultado.memoriasTransferidas}`);
        console.log(`Destino: ${destino}\n`);

        return true;
    }

    // remove uma memoria
    if (comando === "/esquecer") {
        const id = entrada.slice("/esquecer".length).trim();

        if (!/^\d+$/.test(id)) {
            console.log("\nUso: /esquecer ID\n");
            return true;
        }

        const removida = await excluirMemoria(id);

        await atualizarListaMemorias();

        console.log(
            removida
                ? "\nMemória removida.\n"
                : "\nMemória não encontrada.\n"
        );

        return true;
    }


    // cria um relacionamento entre duas memorias
    if (comando === "/relacionar") {
        const argumentos = entrada.slice("/relacionar".length).trim();

        const partes = argumentos.split("|").map(
            parte => parte.trim()
        );

        if (
            partes.length !== 3 ||
            !/^\d+$/.test(partes[0]) ||
            !partes[1] ||
            !/^\d+$/.test(partes[2])
        ) {
            console.log(
                "\nUso: /relacionar ID_ORIGEM | tipo | ID_DESTINO\n"
            );

            return true;
        }

        const relacionamento = criarRelacionamento(
            Number(partes[0]),
            Number(partes[2]),
            partes[1]
        );

        if (relacionamento.criado) {
            console.log("\nRelacionamento criado!");
        } else {
            console.log("\nEsse relacionamento já existe.");
        }

        console.log(
            `ID: ${relacionamento.id}`
        );

        console.log(
            `${relacionamento.source_memory_id} --${relacionamento.relation_type}--> ${relacionamento.target_memory_id}\n`
        );

        return true;
    }

    // lista os relacionamentos de uma memoria
    if (comando === "/relacionamentos") {
        const id = entrada.slice("/relacionamentos".length).trim();

        if (!/^\d+$/.test(id)) {
            console.log("\nUso: /relacionamentos ID\n");
            return true;
        }

        const lista = listarRelacionamentos(Number(id));

        console.log(`\n======= RELACIONAMENTOS DA MEMÓRIA ${id} =======\n`);

        if (lista.length === 0) {
            console.log("Nenhum relacionamento encontrado.\n");
            return true;
        }

        for (const relacao of lista) {
            console.log(`[Relação ${relacao.id}]`);

            console.log(
                `${relacao.source_memory_id} --${relacao.relation_type}--> ${relacao.target_memory_id}`
            );

            console.log(
                `Memória conectada: ${relacao.related_content}\n`
            );
        }

        return true;
    }

    // remove um relacionamento
    if (comando === "/desrelacionar") {
        const id = entrada.slice("/desrelacionar".length).trim();

        if (!/^\d+$/.test(id)) {
            console.log("\nUso: /desrelacionar ID\n");
            return true;
        }

        const removido = excluirRelacionamento(Number(id));

        console.log(
            removido
                ? "\nRelacionamento removido.\n"
                : "\nRelacionamento não encontrado.\n"
        );

        return true;
    }


    // lista sugestoes aguardando aprovacao
    if (comando === "/sugestoesrelacoes") {
        const lista = listarSugestoesRelacionamento();

        console.log("\n======= SUGESTÕES DE RELACIONAMENTOS =======\n");

        if (lista.length === 0) {
            console.log("Nenhuma sugestão pendente.\n");
            return true;
        }

        for (const sugestao of lista) {
            console.log(`[Sugestão ${sugestao.id}]`);

            console.log(
                `Origem [${sugestao.source_memory_id}]: ${sugestao.source_content}`
            );

            console.log(
                `Relação: ${sugestao.relation_type}`
            );

            console.log(
                `Destino [${sugestao.target_memory_id}]: ${sugestao.target_content}`
            );

            console.log(`Motivo: ${sugestao.reason || "Sem motivo informado"}`);
            console.log("");
        }

        return true;
    }

    // aceita uma sugestao
    if (comando === "/aceitarrelacao") {
        const id = entrada.slice("/aceitarrelacao".length).trim();

        if (!/^\d+$/.test(id)) {
            console.log("\nUso: /aceitarrelacao ID\n");
            return true;
        }

        const resultado = aceitarSugestaoRelacionamento(Number(id));

        if (!resultado) {
            console.log("\nSugestão não encontrada.\n");
            return true;
        }

        if (resultado.criado) {
            console.log("\nRelacionamento aprovado e criado!\n");
        } else {
            console.log("\nO relacionamento já existia. Sugestão removida.\n");
        }

        return true;
    }

    // rejeita uma sugestao
    if (comando === "/rejeitarrelacao") {
        const id = entrada.slice("/rejeitarrelacao".length).trim();

        if (!/^\d+$/.test(id)) {
            console.log("\nUso: /rejeitarrelacao ID\n");
            return true;
        }

        const removida = rejeitarSugestaoRelacionamento(Number(id));

        console.log(
            removida
                ? "\nSugestão rejeitada.\n"
                : "\nSugestão não encontrada.\n"
        );

        return true;
    }

    // lista sugestoes de atualizacao de memorias
    if (comando === "/sugestoesatualizacoes") {
        const lista = listarSugestoesAtualizacao();

        console.log("\n======= SUGESTÕES DE ATUALIZAÇÃO =======\n");

        if (lista.length === 0) {
            console.log("Nenhuma sugestão pendente.\n");
            return true;
        }

        for (const sugestao of lista) {
            console.log(`[Sugestão ${sugestao.id}]`);
            console.log(`Memória: ${sugestao.memory_id}`);
            console.log(`Categoria: ${sugestao.category}`);

            console.log(`Conteúdo original: ${sugestao.original_content}`);
            console.log(`Conteúdo atual: ${sugestao.current_content}`);
            console.log(`Conteúdo sugerido: ${sugestao.suggested_content}`);

            console.log(`Motivo: ${sugestao.reason || "Não informado"}`);
            console.log("");
        }

        return true;
    }

    // aceita uma sugestao de atualizacao
    if (comando === "/aceitaratualizacao") {
        const id = entrada.slice("/aceitaratualizacao".length).trim();

        if (!/^\d+$/.test(id)) {
            console.log("\nUso: /aceitaratualizacao ID\n");
            return true;
        }

        try {
            const resultado = aceitarSugestaoAtualizacao(Number(id));

            await atualizarListaMemorias();

            console.log("\nSugestão aprovada!");
            console.log(`Memória: ${resultado.memoriaId}`);
            console.log(`Conteúdo anterior: ${resultado.conteudoAnterior}`);
            console.log(`Conteúdo novo: ${resultado.conteudoNovo}\n`);

        } catch (erro) {
            console.log(`\nNão foi possível aprovar: ${erro.message}\n`);
        }

        return true;
    }

    // rejeita uma sugestao de atualizacao
    if (comando === "/rejeitaratualizacao") {
        const id = entrada.slice("/rejeitaratualizacao".length).trim();

        if (!/^\d+$/.test(id)) {
            console.log("\nUso: /rejeitaratualizacao ID\n");
            return true;
        }

        const removida = rejeitarSugestaoAtualizacao(Number(id));

        if (removida) {
            console.log("\nSugestão rejeitada.\n");
        } else {
            console.log("\nSugestão não encontrada.\n");
        }

        return true;
    }

    // mostra os comandos disponiveis
    if (comando === "/ajuda") {
        console.log(`
COMANDOS DO LOCAL AI AGENT

CONVERSAS
/nova
/sair

MEMÓRIAS
/lembrar categoria | informação
/memorias
/vermemoria ID
/atualizarmemoria ID | novo conteúdo
/movermemoria ID | categoria
/esquecer ID

CATEGORIAS
/categorias
/vercategoria ID ou nome
/novacategoria nome | descrição
/renomearcategoria ID | novo nome
/descricaocategoria ID | nova descrição
/excluircategoria ID | categoria de destino

RELACIONAMENTOS
/relacionar ID_ORIGEM | tipo | ID_DESTINO
/relacionamentos ID
/desrelacionar ID

SUGESTÕES DE RELACIONAMENTOS
/sugestoesrelacoes
/aceitarrelacao ID
/rejeitarrelacao ID

SUGESTÕES DE ATUALIZAÇÃO
/sugestoesatualizacoes
/aceitaratualizacao ID
/rejeitaratualizacao ID

OUTROS
/ajuda
`);

        return true;
    }

    return false;
}

module.exports = {
    executarComando
};
