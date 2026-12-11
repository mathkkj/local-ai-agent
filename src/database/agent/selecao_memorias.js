const palavrasComuns = new Set([
    "a", "as", "o", "os", "um", "uma", "uns", "umas",
    "ao", "aos", "da", "das", "de", "do", "dos", "e", "em",
    "na", "nas", "no", "nos", "ou", "para", "pela", "pelas",
    "pelo", "pelos", "por", "com", "sem", "que", "se", "como",
    "quando", "onde", "qual", "quais", "quem", "isso", "essa",
    "esse", "essas", "esses", "ele", "ela", "eles", "elas",
    "eu", "me", "meu", "meus", "minha", "minhas", "voce",
    "voces", "seu", "seus", "sua", "suas", "tambem", "muito",
    "mais", "menos", "sobre", "entre", "ate", "ja", "agora",
    "hoje", "aqui", "ali", "pois", "porque", "entao"
]);

function normalizarTexto(texto) {
    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .trim()
        .replace(/\s+/g, " ");
}

function tokenizar(texto) {
    return new Set(
        (normalizarTexto(texto).match(/[\p{L}\p{N}]{3,}/gu) || [])
            .filter(token => !palavrasComuns.has(token))
    );
}

function selecionarMemoriasRelevantes(
    consulta,
    memorias,
    limite = 20
) {
    if (!Array.isArray(memorias) || memorias.length === 0) {
        return [];
    }

    const textoConsulta = Array.isArray(consulta)
        ? consulta.join("\n")
        : String(consulta || "");
    const tokensConsulta = tokenizar(textoConsulta);

    if (tokensConsulta.size === 0) {
        return [];
    }

    const documentos = memorias
        .map((memoria, indice) => ({ memoria, indice }))
        .filter(({ memoria }) =>
            memoria &&
            typeof memoria.content === "string" &&
            memoria.content.trim()
        )
        .map(({ memoria, indice }) => ({
            memoria,
            indice,
            tokens: tokenizar(memoria.content)
        }));

    const frequencias = new Map();

    for (const documento of documentos) {
        for (const token of documento.tokens) {
            frequencias.set(token, (frequencias.get(token) || 0) + 1);
        }
    }

    const totalDocumentos = Math.max(documentos.length, 1);
    const ranqueadas = [];

    for (const documento of documentos) {
        let pontuacao = 0;

        for (const token of tokensConsulta) {
            if (!documento.tokens.has(token)) {
                continue;
            }

            const frequencia = frequencias.get(token) || 0;
            pontuacao += 1 + Math.log(
                (totalDocumentos + 1) / (frequencia + 1)
            );
        }

        if (pontuacao === 0) {
            continue;
        }

        // Usa a ordem recebida como desempate leve, sem superar relevancia textual.
        const recencia = 1 - documento.indice / Math.max(memorias.length, 1);
        pontuacao += recencia * 0.01;

        ranqueadas.push({
            memoria: documento.memoria,
            pontuacao,
            indice: documento.indice
        });
    }

    const limiteSeguro = Math.max(0, Math.trunc(Number(limite) || 0));

    return ranqueadas
        .sort((a, b) =>
            b.pontuacao - a.pontuacao || a.indice - b.indice
        )
        .slice(0, limiteSeguro)
        .map(item => item.memoria);
}

module.exports = {
    normalizarTexto,
    selecionarMemoriasRelevantes
};
