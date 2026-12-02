
function normalizarMemoria(texto) {
    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/[.,!?;:"'()[\]{}]/g, " ")
        .replace(/\s+/g, " ");
}

// cria o processador de memorias com dependencias configuraveis
function criarProcessadorMemorias(dependencias = {}) {
    const {
        listarMemorias,
        extrairAtualizacoes,
        criarSugestaoAtualizacao,
        extrairMemorias,
        salvarMemoria,
        atualizarListaMemorias,
        extrairRelacionamentos,
        criarSugestaoRelacionamento,
        logger = console
    } = dependencias;

    const funcoesObrigatorias = [
        listarMemorias,
        extrairAtualizacoes,
        criarSugestaoAtualizacao,
        extrairMemorias,
        salvarMemoria,
        atualizarListaMemorias,
        extrairRelacionamentos,
        criarSugestaoRelacionamento
    ];

    if (funcoesObrigatorias.some(funcao => typeof funcao !== "function")) {
        throw new Error("Dependencias do processador de memorias invalidas.");
    }

    function log(...dados) {
        if (typeof logger.log === "function") {
            logger.log(...dados);
        }
    }

    function erro(...dados) {
        if (typeof logger.error === "function") {
            logger.error(...dados);
        }
    }

    async function processarLoteMemorias(mensagensUsuario) {
        const resumo = {
            atualizacoesCriadas: 0,
            atualizacoesRejeitadas: 0,
            memoriasAdicionadas: 0,
            memoriasRejeitadas: 0,
            relacionamentosCriados: 0
        };

        if (
            !Array.isArray(mensagensUsuario) ||
            mensagensUsuario.length === 0
        ) {
            return resumo;
        }

        log("\n[Memória] Analisando novas mensagens...\n");

        const existentes = await listarMemorias(500);

        // procura correcoes em memorias existentes
        if (existentes.length > 0) {
            try {
                log(
                    "[Atualizações] Procurando correções nas memórias...\n"
                );

                const candidatasAtualizacao = await extrairAtualizacoes(
                    mensagensUsuario,
                    existentes
                );

                for (const candidata of candidatasAtualizacao || []) {
                    if (
                        !candidata ||
                        !Number.isInteger(candidata.memory_id) ||
                        typeof candidata.suggested_content !== "string" ||
                        !candidata.suggested_content.trim() ||
                        typeof candidata.reason !== "string" ||
                        typeof candidata.source_text !== "string" ||
                        typeof candidata.evidence !== "string" ||
                        !Number.isInteger(candidata.source_message_index)
                    ) {
                        resumo.atualizacoesRejeitadas++;
                        continue;
                    }

                    // confere se a mensagem original existe
                    const mensagemOriginal =
                        mensagensUsuario[candidata.source_message_index];

                    if (typeof mensagemOriginal !== "string") {
                        resumo.atualizacoesRejeitadas++;
                        continue;
                    }

                    // encontra a memoria que sera atualizada
                    const memoriaOriginal = existentes.find(
                        memoria => memoria.id === candidata.memory_id
                    );

                    if (!memoriaOriginal) {
                        resumo.atualizacoesRejeitadas++;
                        continue;
                    }

                    // impede alteracao baseada em uma memoria desatualizada
                    if (
                        candidata.original_content !== memoriaOriginal.content
                    ) {
                        resumo.atualizacoesRejeitadas++;

                        log(
                            "[Atualizações] Sugestão rejeitada: memória original divergente."
                        );

                        continue;
                    }

                    const mensagemNormalizada =
                        normalizarMemoria(mensagemOriginal);

                    const fonteNormalizada =
                        normalizarMemoria(candidata.source_text);

                    const evidenciaNormalizada =
                        normalizarMemoria(candidata.evidence);

                    // valida novamente a origem da evidencia
                    const origemValida =
                        fonteNormalizada &&
                        evidenciaNormalizada &&
                        mensagemNormalizada.includes(fonteNormalizada) &&
                        fonteNormalizada.includes(evidenciaNormalizada);

                    if (!origemValida) {
                        resumo.atualizacoesRejeitadas++;

                        log(
                            "[Atualizações] Sugestão rejeitada: evidência inválida."
                        );

                        continue;
                    }

                    // cria uma sugestao sem alterar a memoria original
                    const resultado = criarSugestaoAtualizacao(
                        candidata.memory_id,
                        candidata.suggested_content,
                        candidata.reason
                    );

                    if (!resultado || !resultado.criada) {
                        continue;
                    }

                    resumo.atualizacoesCriadas++;

                    const sugestao = resultado.sugestao;

                    log(
                        `[Atualizações] Sugestão #${sugestao.id} ` +
                        `para a memória ${sugestao.memory_id}.`
                    );

                    log(`Novo conteúdo: ${sugestao.suggested_content}`);

                    log(
                        `Motivo: ${sugestao.reason || "Não informado"}\n`
                    );
                }

                if (resumo.atualizacoesCriadas > 0) {
                    log(
                        `[Atualizações] ${resumo.atualizacoesCriadas} sugestão(ões) criada(s).`
                    );

                    log(
                        "Use /sugestoesatualizacoes para consultar.\n"
                    );
                } else {
                    log(
                        "[Atualizações] Nenhuma correção nova encontrada.\n"
                    );
                }

                if (resumo.atualizacoesRejeitadas > 0) {
                    log(
                        `[Atualizações] ${resumo.atualizacoesRejeitadas} sugestão(ões) rejeitada(s) na validação.\n`
                    );
                }

            } catch (falha) {
                erro(
                    "\n[Atualizações] Erro na análise:",
                    falha.message,
                    "\n"
                );
            }
        }

        // extrai informacoes novas
        const candidatas = await extrairMemorias(
            mensagensUsuario,
            existentes
        );

        const memoriasConhecidas = new Set(
            existentes.map(memoria =>
                normalizarMemoria(memoria.content)
            )
        );

        const novasMemorias = [];

        for (const candidata of candidatas || []) {
            if (
                !candidata ||
                typeof candidata.content !== "string" ||
                !candidata.content.trim() ||
                !Number.isInteger(candidata.source_message_index)
            ) {
                resumo.memoriasRejeitadas++;
                continue;
            }

            // confere a origem da evidencia novamente
            const mensagemOriginal =
                mensagensUsuario[candidata.source_message_index];

            const fonte = candidata.source_text;
            const evidencia = candidata.evidence;

            if (
                typeof mensagemOriginal !== "string" ||
                typeof fonte !== "string" ||
                typeof evidencia !== "string"
            ) {
                resumo.memoriasRejeitadas++;

                log(
                    "[Memória] Candidata sem evidencia valida."
                );

                continue;
            }

            const mensagemNormalizada =
                normalizarMemoria(mensagemOriginal);

            const fonteNormalizada =
                normalizarMemoria(fonte);

            const evidenciaNormalizada =
                normalizarMemoria(evidencia);

            const origemValida =
                fonteNormalizada &&
                evidenciaNormalizada &&
                mensagemNormalizada.includes(fonteNormalizada) &&
                fonteNormalizada.includes(evidenciaNormalizada);

            if (!origemValida) {
                resumo.memoriasRejeitadas++;

                log(
                    "[Memória] Candidata rejeitada: evidencia nao corresponde a mensagem."
                );

                continue;
            }

            const textoNormalizado =
                normalizarMemoria(candidata.content);

            if (
                !textoNormalizado ||
                memoriasConhecidas.has(textoNormalizado)
            ) {
                continue;
            }

            // salva somente o conteudo, sem os dados de validacao
            const memoriaSalva = await salvarMemoria(
                candidata.content,
                candidata.category || "geral"
            );

            novasMemorias.push(memoriaSalva);
            existentes.push(memoriaSalva);

            memoriasConhecidas.add(textoNormalizado);
            resumo.memoriasAdicionadas++;

            log(
                `[Memória] Salva automaticamente: ID ${memoriaSalva.id} (${memoriaSalva.category})`
            );
        }

        if (resumo.memoriasAdicionadas > 0) {
            await atualizarListaMemorias();

            log(
                `\n[Memória] ${resumo.memoriasAdicionadas} memória(s) adicionada(s) ao banco.\n`
            );
        } else {
            log(
                "[Memória] Nenhuma informação nova encontrada.\n"
            );
        }

        if (resumo.memoriasRejeitadas > 0) {
            log(
                `[Memória] ${resumo.memoriasRejeitadas} candidata(s) rejeitada(s) na validação.\n`
            );
        }

        // procura relacionamentos entre memorias novas e antigas
        if (novasMemorias.length > 0) {
            try {
                log(
                    "\n[Relações] Procurando conexões entre memórias...\n"
                );

                const sugestoes = await extrairRelacionamentos(
                    novasMemorias,
                    existentes
                );

                for (const sugestao of sugestoes || []) {
                    const resultado = criarSugestaoRelacionamento(
                        sugestao.source_memory_id,
                        sugestao.target_memory_id,
                        sugestao.relation_type,
                        sugestao.reason
                    );

                    if (!resultado || !resultado.criada) {
                        continue;
                    }

                    resumo.relacionamentosCriados++;

                    log(
                        `[Relações] Sugestão #${resultado.id}: ` +
                        `${resultado.source_memory_id} --${resultado.relation_type}--> ` +
                        `${resultado.target_memory_id}`
                    );
                }

                if (resumo.relacionamentosCriados > 0) {
                    log(
                        `\n[Relações] ${resumo.relacionamentosCriados} nova(s) sugestão(ões).`
                    );

                    log(
                        "Use /sugestoesrelacoes para consultar.\n"
                    );
                } else {
                    log(
                        "[Relações] Nenhuma conexão nova relevante encontrada.\n"
                    );
                }

            } catch (falha) {
                erro(
                    "\n[Relações] Erro na análise:",
                    falha.message,
                    "\n"
                );
            }
        }

        return resumo;
    }

    return processarLoteMemorias;
}

module.exports = {
    criarProcessadorMemorias
};
