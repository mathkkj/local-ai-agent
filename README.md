# Local AI Agent

Um agente de inteligencia artificial desenvolvido em Node.js, com suporte a modelos locais e APIs externas, memoria de longo prazo e historico de conversas.

O projeto surgiu com a ideia de criar meu proprio assistente de IA, que consiga conversar, guardar informacoes importantes e utilizar essas informacoes em conversas futuras.

Atualmente, o agente funciona pelo terminal e utiliza SQLite para armazenar conversas e memorias.

## Funcionalidades

- Conversas com modelos de inteligencia artificial.
- Historico de conversas armazenado localmente.
- Memoria de longo prazo.
- Extracao automatica de informacoes importantes.
- Categorias dinamicas para organizar memorias.
- Relacionamentos entre memorias.
- Sugestoes de atualizacao com aprovacao do usuario.
- Respostas em streaming.
- Geracao de dados estruturados em JSON.
- Comandos para gerenciar conversas e memorias.
- Suporte a diferentes provedores de IA.

## Provedores de IA

O projeto possui uma estrutura modular para integrar diferentes provedores sem precisar alterar todo o codigo principal.

| Provedor | Status |
|---|---|
| Ollama | Implementado e funcionando |
| OpenRouter | Implementado e testado |
| Cloudflare Workers AI | Integracao adicionada, em testes |
| Groq | Integracao adicionada, em testes |

Cada usuario pode configurar suas proprias credenciais e escolher o provedor e o modelo que deseja utilizar.

## Tecnologias

- **Node.js:** ambiente de execucao.
- **JavaScript:** desenvolvimento da aplicacao.
- **SQLite:** armazenamento de conversas e memorias.
- **Vercel AI SDK:** comunicacao com os modelos.
- **OpenAI Compatible API:** integracao com diferentes provedores.
- **Ollama:** execucao de modelos locais.

## Instalacao

E necessario ter o Node.js e o npm instalados.

Clone o repositorio:

```bash
git clone URL_DO_REPOSITORIO
```

Entre na pasta do projeto:

```bash
cd local-ai-agent
```

Instale as dependencias:

```bash
npm install
```

## Configuracao

O agente utiliza um arquivo `.env` para armazenar as configuracoes do provedor escolhido.

Para facilitar essa etapa, existe um configurador interativo:

```bash
node configurar-ia.js
```

Nele, voce pode escolher o provedor, informar suas credenciais e selecionar o modelo.

Tambem existe a possibilidade de preencher as credenciais diretamente no arquivo `config.local.js`.

Cada usuario deve utilizar suas proprias chaves de API. Esses arquivos nao devem ser enviados ao GitHub.

## Como executar

Depois de instalar as dependencias e configurar o provedor:

```bash
npm start
```

Para consultar os comandos disponiveis dentro do agente:

```text
/ajuda
```

## Memoria e armazenamento

As conversas e memorias sao armazenadas em um banco de dados SQLite.

O banco utiliza as seguintes estruturas:

- `conversations`: conversas.
- `messages`: mensagens do historico.
- `memories`: memorias individuais.
- `memory_categories`: categorias.
- `memory_relations`: relacionamentos entre memorias.
- `memory_relation_suggestions`: sugestoes de relacionamentos.
- `memory_update_suggestions`: sugestoes de atualizacao.

A ideia e manter as informacoes organizadas e permitir que o agente recupere dados relevantes sem depender apenas do historico da conversa atual.

## Desenvolvimento

O projeto ainda esta em desenvolvimento. Atualmente, estou trabalhando na estabilizacao do sistema de memoria, na integracao de novos provedores e na melhoria dos testes automatizados.

Algumas das funcionalidades que pretendo desenvolver:

- Busca semantica de memorias utilizando embeddings.
- Utilizacao de modelos diferentes para tarefas especificas.
- Sistema de avaliacao e comparacao de modelos.
- Assistente de programacao capaz de analisar projetos e codigos.
- Acesso a arquivos e ferramentas do computador.
- Interface grafica.
- Acesso ao agente por outros dispositivos da rede.

A disponibilizacao do agente por uma API para acesso pelo notebook tambem faz parte dos planos futuros.