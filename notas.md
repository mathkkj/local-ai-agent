# LOCAL AI AGENT

## DESENVOLVIMENTO ATUAL

### Conversas e historico: Implementado
- Salvar mensagens e respostas no SQLite.
- Recuperar a ultima conversa.
- Carregar o historico de conversas anteriores.
- Manter o contexto durante as conversas.
- Criar conversas separadas pelo comando `/nova`.
- Salvar o titulo inicial de cada conversa.
- Utilizar as ultimas mensagens como contexto para gerar respostas.
- Gerar respostas utilizando streaming.

### MEMORIA DE LONGO PRAZO: Em estabilizacao

**Extracao e gerenciamento**
- Extracao automatica de informacoes das conversas: Implementado.
- Validacao de informacoes por evidencias: Implementado.
- Salvamento automatico de memorias: Implementado.
- Busca de memorias por ID: Implementado.
- Listagem e exclusao de memorias: Implementado.
- Atualizacao manual de memorias: Implementado.
- Categorias dinamicas no SQLite: Implementado.
- Criacao, consulta, atualizacao e exclusao de categorias: Implementado.

**Relacionamentos entre memorias**
- Estrutura de relacionamentos no SQLite: Implementado.
- Criacao e exclusao manual de relacionamentos: Implementado.
- Listagem de relacionamentos: Implementado.
- Extracao automatica de possiveis relacionamentos: Implementado.
- Criacao de sugestoes de relacionamentos: Implementado.
- Aprovacao e rejeicao de sugestoes: Implementado.

**Atualizacao inteligente de memorias**
- Identificacao de possiveis correcoes: Implementado.
- Identificacao de informacoes que complementam memorias existentes: Implementado.
- Validacao das evidencias das atualizacoes: Implementado.
- Criacao de sugestoes de atualizacao: Implementado.
- Aprovacao e rejeicao de atualizacoes: Implementado.
- Protecao contra alteracoes concorrentes: Implementado.

**Processamento automatico**
- Agrupamento de mensagens para analise automatica: Implementado.
- Processamento de mensagens em lotes de tres: Implementado.
- Fila para evitar analises simultaneas: Implementado.
- Processamento das mensagens pendentes ao iniciar uma nova conversa: Implementado.
- Processamento das mensagens restantes ao encerrar o agente: Implementado.
- Processador de memorias separado em um modulo proprio: Implementado.
- Separacao completa do controle da fila em relacao ao `index.js`: Pendente.

### SISTEMA DE LLMs E PROVEDORES: Em desenvolvimento

**Gerenciador de modelos**
- Integracao com Vercel AI SDK: Implementado.
- Gerenciador centralizado de provedores: Implementado.
- Carregamento dinamico do SDK: Implementado.
- Escolha do provedor pelo arquivo `.env`: Implementado.
- Escolha de provedor e modelo por chamada: Implementado.
- Geracao de respostas completas: Implementado.
- Geracao de respostas em streaming: Implementado.
- Geracao de objetos estruturados com JSON Schema: Implementado.
- Configuracao do limite de tokens de saida: Implementado.
- Configuracoes especificas para cada provedor: Parcialmente implementado.

**Provedores**
- Ollama: Implementado e funcionando.
- OpenRouter: Implementado e testado.
- Cloudflare Workers AI: Integrado ao gerenciador, aguardando testes.
- Groq: Integrado ao gerenciador, aguardando testes.
- OpenAI: Arquivo do provedor criado, mas ainda nao integrado ao gerenciador principal.
- Google Gemini: Nao implementado.
- Anthropic: Nao implementado.

**Configuracao dos provedores**
- Configuracao pelo arquivo `.env`: Implementado.
- Modelos padrao definidos por provedor: Implementado.
- Um arquivo separado para cada provedor: Implementado.
- Configurador interativo pelo terminal: Implementado.
- Possibilidade de colocar as credenciais diretamente no `config.local.js`: Implementado no configurador.
- Configuracao de credenciais proprias para cada usuario: Implementado.
- Protecao dos arquivos de credenciais pelo `.gitignore`: Configurado.
- Teste automatico de conexao e validacao das credenciais: Pendente.

### COMANDOS DO AGENTE: Implementado

**Conversas**
- `/nova`: Inicia uma nova conversa.
- `/sair`: Encerra o agente.
- `/ajuda`: Mostra os comandos disponiveis.

**Memorias**
- `/lembrar`: Salva uma memoria manualmente.
- `/memorias`: Lista as memorias.
- `/vermemoria`: Consulta uma memoria pelo ID.
- `/atualizarmemoria`: Atualiza uma memoria.
- `/movermemoria`: Altera a categoria de uma memoria.
- `/esquecer`: Exclui uma memoria.

**Categorias**
- `/categorias`: Lista as categorias.
- `/vercategoria`: Consulta uma categoria.
- `/novacategoria`: Cria uma categoria.
- `/renomearcategoria`: Altera o nome de uma categoria.
- `/descricaocategoria`: Altera a descricao de uma categoria.
- `/excluircategoria`: Exclui uma categoria e transfere suas memorias.

**Relacionamentos**
- `/relacionar`: Cria um relacionamento entre duas memorias.
- `/relacionamentos`: Lista os relacionamentos de uma memoria.
- `/desrelacionar`: Exclui um relacionamento.

**Sugestoes**
- `/sugestoesrelacoes`: Lista sugestoes de relacionamentos.
- `/aceitarrelacao`: Aprova uma sugestao de relacionamento.
- `/rejeitarrelacao`: Rejeita uma sugestao de relacionamento.
- `/sugestoesatualizacoes`: Lista sugestoes de atualizacao.
- `/aceitaratualizacao`: Aprova uma atualizacao.
- `/rejeitaratualizacao`: Rejeita uma atualizacao.

### TESTES AUTOMATIZADOS: Em desenvolvimento
- Configuracao com Node.js Test Runner: Implementado.
- Testes de CRUD de memorias: Implementado.
- Testes de atualizacoes: Implementado.
- Testes de relacionamentos: Implementado.
- Testes dos extratores com respostas simuladas: Implementado.
- Testes de validacao de IDs e evidencias: Implementado.
- Testes de respostas JSON invalidas e erros HTTP: Implementado.
- Reversao das alteracoes de teste com SAVEPOINT e ROLLBACK: Implementado.
- Testes de integracao do processamento automatico: Proxima etapa.
- Testes com respostas reais dos modelos: Parcialmente realizados.
- Testes dos provedores Cloudflare e Groq: Pendente.
- Testes do provedor OpenAI: Pendente.
- Scripts de avaliacao e comparacao de modelos: A desenvolver.

## BANCO DE DADOS

**SQLite**

Localizacao: `%LOCALAPPDATA%/LocalAI/data/local-ai.db`

Principais tabelas:
- `conversations`: armazena as conversas.
- `messages`: armazena as mensagens.
- `memories`: armazena as memorias individuais.
- `memory_categories`: armazena as categorias dinamicas.
- `memory_relations`: armazena os relacionamentos entre memorias.
- `memory_relation_suggestions`: armazena sugestoes de relacionamentos.
- `memory_update_suggestions`: armazena sugestoes de atualizacao de memorias.

## ESTRUTURA DE MEMORIA

A ideia e organizar as informacoes em diferentes niveis:

1. Categorias dinamicas para organizar as memorias.
2. Memorias individuais associadas as categorias.
3. Relacionamentos entre memorias.
4. Sugestoes de alteracoes que precisam da aprovacao do usuario.
5. Busca semantica por similaridade.

## PROXIMAS ETAPAS

### Estabilizacao e organizacao
- Separar completamente o processamento automatico de memorias do `index.js`.
- Melhorar a organizacao dos modulos.
- Criar testes de integracao do fluxo completo.
- Melhorar a consistencia das informacoes extraidas.
- Evitar memorias duplicadas ou muito fragmentadas.
- Melhorar a identificacao de referencias e contradicoes.
- Revisar o tratamento de erros dos provedores.
- Integrar o provedor OpenAI ao gerenciador ou remover o modulo caso nao seja utilizado.

### Provedores e modelos
- Testar as integracoes com Cloudflare e Groq.
- Validar as credenciais e a conexao de cada provedor.
- Testar geracao de texto, streaming e objetos estruturados em cada servico.
- Permitir que diferentes agentes utilizem provedores diferentes.
- Utilizar modelos especificos para extracao e atualizacao de memorias.
- Preparar a escolha de modelos de acordo com cada tarefa.
- Implementar um sistema de fallback quando um provedor estiver indisponivel.
- Acompanhar os limites de requisicoes e as cotas dos servicos.

### Avaliacao de modelos
- Criar scripts para avaliar diferentes modelos.
- Utilizar as mesmas tarefas para comparar as respostas.
- Avaliar a qualidade, precisao e consistencia das respostas.
- Testar a capacidade de programacao e depuracao.
- Comparar os resultados na extracao e atualizacao de memorias.
- Avaliar a geracao de objetos estruturados.
- Comparar velocidade e consumo de tokens.
- Registrar os resultados para ajudar na escolha dos modelos.

### Pesquisa semantica
- Integrar `sqlite-vec` ou outra extensao vetorial ao SQLite.
- Implementar a geracao de embeddings.
- Armazenar os embeddings localmente.
- Buscar memorias por similaridade semantica.
- Combinar busca textual e semantica.

## FUTURAS FUNCIONALIDADES

### Suporte a diferentes LLMs
- Adicionar novos provedores e modelos.
- Integrar outros servicos de inteligencia artificial.
- Trabalhar com modelos locais e APIs externas.
- Permitir trocar de modelo sem modificar o codigo principal.
- Facilitar a criacao de novos modulos de provedores.
- Escolher modelos de acordo com a tarefa.
- Utilizar modelos diferentes para funcoes especificas.
- Permitir que diferentes agentes trabalhem com modelos distintos.
- Desenvolver um sistema de orquestracao entre modelos.

### Assistente de programacao
- Acessar arquivos do proprio PC.
- Explorar a estrutura de projetos.
- Analisar e explicar codigos.
- Identificar bugs e sugerir correcoes.
- Criar, editar e manipular arquivos.
- Executar comandos e testes com aprovacao do usuario.
- Integrar com Git e GitHub.
- Consultar documentacoes de tecnologias.

### Outras funcionalidades
- Gerar imagens.
- Criar uma interface grafica.
- Criar um instalador para Windows.
- Permitir acessar o agente pelo notebook.
- Gerenciar configuracoes e permissoes.
- Implementar backups e restauracao de dados.

## VISAO DO PROJETO

A ideia e desenvolver um agente de IA que consiga funcionar localmente, mas que tambem possa utilizar diferentes modelos e provedores externos quando necessario.

Quero que o agente consiga conversar, guardar informacoes importantes, utilizar essas informacoes em conversas futuras, aprender com correcoes e relacionar memorias. Tambem pretendo desenvolver funcionalidades para ajudar com programacao e realizar tarefas no computador.

