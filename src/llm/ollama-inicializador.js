const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const https = require("node:https");
const { spawn, execFile } = require("node:child_process");
const { promisify } = require("node:util");

const executarArquivo = promisify(execFile);
const URL_INSTALADOR_OLLAMA = "https://ollama.com/download/OllamaSetup.exe";
const URL_PADRAO = "http://127.0.0.1:11434";

function obterUrlBase() {
    const configurada = process.env.OLLAMA_BASE_URL || `${URL_PADRAO}/v1`;
    const base = new URL(configurada);

    base.pathname = base.pathname.replace(/\/v1\/?$/, "").replace(/\/$/, "");
    base.search = "";
    base.hash = "";

    return base;
}

function ehOllamaLocal(url) {
    return ["127.0.0.1", "localhost", "::1"].includes(url.hostname);
}

async function requisitarJson(url, opcoes = {}) {
    const { timeoutMs = 5000, ...opcoesFetch } = opcoes;
    const resposta = await fetch(url, {
        ...opcoesFetch,
        signal: AbortSignal.timeout(timeoutMs)
    });

    const texto = await resposta.text();
    let corpo = {};

    try {
        corpo = texto ? JSON.parse(texto) : {};
    } catch {
        corpo = { mensagem: texto };
    }

    if (!resposta.ok) {
        throw new Error(corpo.error || corpo.mensagem || `HTTP ${resposta.status}`);
    }

    return corpo;
}

async function servidorDisponivel(base) {
    try {
        await requisitarJson(new URL("/api/tags", base), { timeoutMs: 1500 });
        return true;
    } catch {
        return false;
    }
}

function baixarArquivo(url, destino, redirecionamentos = 0) {
    return new Promise((resolve, reject) => {
        if (redirecionamentos > 5) {
            reject(new Error("O download do instalador excedeu os redirecionamentos."));
            return;
        }

        https.get(url, resposta => {
            if ([301, 302, 303, 307, 308].includes(resposta.statusCode)) {
                resposta.resume();
                const localizacao = resposta.headers.location;

                if (!localizacao) {
                    reject(new Error("O servidor nao informou o destino do download."));
                    return;
                }

                baixarArquivo(new URL(localizacao, url), destino, redirecionamentos + 1)
                    .then(resolve, reject);
                return;
            }

            if (resposta.statusCode !== 200) {
                resposta.resume();
                reject(new Error(`Falha ao baixar Ollama: HTTP ${resposta.statusCode}.`));
                return;
            }

            const arquivo = fs.createWriteStream(destino);
            const tamanhoTotal = Number(resposta.headers["content-length"] || 0);
            let recebido = 0;
            let ultimoPercentual = -10;

            resposta.on("data", bloco => {
                recebido += bloco.length;

                if (tamanhoTotal > 0) {
                    const percentual = Math.floor(recebido / tamanhoTotal * 100);

                    if (percentual >= ultimoPercentual + 10) {
                        ultimoPercentual = percentual;
                        process.stdout.write(`\r[Ollama] Baixando instalador: ${percentual}%`);
                    }
                }
            });

            resposta.pipe(arquivo);
            arquivo.on("finish", () => {
                arquivo.close(() => {
                    process.stdout.write("\n");
                    resolve();
                });
            });
            arquivo.on("error", erro => {
                fs.rm(destino, { force: true }, () => reject(erro));
            });
            resposta.on("error", erro => {
                arquivo.destroy();
                fs.rm(destino, { force: true }, () => reject(erro));
            });
        }).on("error", reject);
    });
}

async function verificarAssinaturaWindows(caminho) {
    const powershell = path.join(
        process.env.SystemRoot || "C:\\Windows",
        "System32",
        "WindowsPowerShell",
        "v1.0",
        "powershell.exe"
    );

    const comando = [
        "$assinatura = Get-AuthenticodeSignature -LiteralPath $env:LOCAL_AI_OLLAMA_INSTALLER",
        "if ($assinatura.Status -ne 'Valid' -or $assinatura.SignerCertificate.Subject -notmatch '(^|, )O=Ollama Inc\\.(,|$)') { exit 1 }"
    ].join("; ");

    try {
        await executarArquivo(powershell, ["-NoProfile", "-Command", comando], {
            windowsHide: true,
            timeout: 30000,
            env: {
                ...process.env,
                LOCAL_AI_OLLAMA_INSTALLER: caminho
            }
        });
    } catch {
        throw new Error(
            "A assinatura digital do instalador do Ollama nao foi validada. O instalador foi descartado."
        );
    }
}

async function instalarOllamaWindows() {
    const pastaTemporaria = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), "local-ai-ollama-")
    );
    const instalador = path.join(pastaTemporaria, "OllamaSetup.exe");

    try {
        console.log("[Ollama] Ollama nao encontrado. Baixando o instalador oficial...");
        await baixarArquivo(URL_INSTALADOR_OLLAMA, instalador);
        await verificarAssinaturaWindows(instalador);

        console.log("[Ollama] Instalando para este usuario...");
        await executarArquivo(instalador, [
            "/VERYSILENT",
            "/NORESTART",
            "/SUPPRESSMSGBOXES"
        ], {
            windowsHide: true,
            timeout: 10 * 60 * 1000
        });
    } finally {
        await fs.promises.rm(pastaTemporaria, { recursive: true, force: true });
    }
}

function localizarExecutavelOllama() {
    const candidatos = [
        process.env.OLLAMA_EXECUTABLE,
        process.env.LOCALAPPDATA && path.join(
            process.env.LOCALAPPDATA,
            "Programs",
            "Ollama",
            "ollama.exe"
        ),
        ...String(process.env.PATH || "")
            .split(path.delimiter)
            .map(pasta => path.join(pasta, "ollama.exe"))
    ].filter(Boolean);

    return candidatos.find(candidato => fs.existsSync(candidato)) || null;
}

function iniciarServidorOllama(base) {
    const executavel = localizarExecutavelOllama();

    if (!executavel) {
        throw new Error(
            "O Ollama foi instalado, mas o executavel nao foi encontrado. Reinicie o terminal e tente novamente."
        );
    }

    const servidor = spawn(executavel, ["serve"], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: {
            ...process.env,
            OLLAMA_HOST: `${base.hostname}:${base.port || "11434"}`
        }
    });

    servidor.on("error", erro => {
        process.stderr.write(`[Ollama] Nao foi possivel iniciar o servidor: ${erro.message}\n`);
    });

    servidor.unref();
}

async function aguardarServidor(base, tentativas = 30) {
    for (let tentativa = 0; tentativa < tentativas; tentativa += 1) {
        if (await servidorDisponivel(base)) {
            return;
        }

        await new Promise(resolve => setTimeout(resolve, 1000));
    }

    throw new Error(
        "O servidor do Ollama nao respondeu em http://127.0.0.1:11434. Abra o Ollama e tente novamente."
    );
}

async function baixarModelo(base, modelo) {
    console.log(`[Ollama] Baixando o modelo ${modelo}. Isso pode levar alguns minutos...`);

    const resposta = await fetch(new URL("/api/pull", base), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: modelo, stream: true })
    });

    if (!resposta.ok || !resposta.body) {
        const detalhe = await resposta.text().catch(() => "");
        throw new Error(detalhe || `Falha ao baixar o modelo: HTTP ${resposta.status}.`);
    }

    const leitor = resposta.body.getReader();
    const decodificador = new TextDecoder();
    let buffer = "";
    let ultimoStatus = "";
    let ultimoPercentual = -10;

    while (true) {
        const { value, done } = await leitor.read();
        buffer += decodificador.decode(value || new Uint8Array(), { stream: !done });

        const linhas = buffer.split(/\r?\n/);
        buffer = linhas.pop() || "";

        for (const linha of linhas) {
            if (!linha.trim()) continue;

            const evento = JSON.parse(linha);
            if (evento.error) throw new Error(evento.error);

            const status = evento.status || "Baixando modelo";
            const percentual = evento.total
                ? Math.floor((evento.completed || 0) / evento.total * 100)
                : null;

            if (status !== ultimoStatus || (percentual !== null && percentual >= ultimoPercentual + 10)) {
                ultimoStatus = status;
                if (percentual !== null) ultimoPercentual = percentual;
                process.stdout.write(`\r[Ollama] ${status}${percentual === null ? "" : ` ${percentual}%`}   `);
            }
        }

        if (done) break;
    }

    if (buffer.trim()) {
        const evento = JSON.parse(buffer);
        if (evento.error) throw new Error(evento.error);
    }

    process.stdout.write("\n");
    console.log(`[Ollama] Modelo ${modelo} pronto.\n`);
}

async function prepararOllama(modelo) {
    const base = obterUrlBase();

    if (!await servidorDisponivel(base)) {
        if (!ehOllamaLocal(base)) {
            throw new Error(
                `Nao foi possivel conectar ao Ollama em ${base.origin}. Verifique OLLAMA_BASE_URL e se o servidor esta ligado.`
            );
        }

        if (process.platform !== "win32") {
            throw new Error(
                "O Ollama nao foi encontrado. Instale-o pelo site oficial https://ollama.com/download e abra o aplicativo uma vez."
            );
        }

        if (localizarExecutavelOllama()) {
            iniciarServidorOllama(base);
        } else {
            await instalarOllamaWindows();

            if (!await servidorDisponivel(base)) {
                iniciarServidorOllama(base);
            }
        }

        await aguardarServidor(base);
    }

    const resposta = await requisitarJson(new URL("/api/tags", base));
    const modelos = Array.isArray(resposta.models) ? resposta.models : [];
    const instalado = modelos.some(item =>
        item.name === modelo || item.model === modelo
    );

    if (!instalado) {
        await baixarModelo(base, modelo);
    } else {
        console.log(`[Ollama] Modelo ${modelo} já está instalado.\n`);
    }
}

module.exports = { prepararOllama };
