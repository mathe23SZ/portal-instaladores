# Portal de Instaladores

Aplicação web Full Stack construída com **Node.js**, **Express** e **Google Drive API v3** para centralizar, pesquisar e distribuir instaladores de sistemas e ferramentas auxiliares em rede local.

O projeto conta com **Modo Demonstração automático**: caso o repositório seja executado sem credenciais do Google Cloud configuradas, o servidor sobe normalmente com dados fictícios para visualização completa da interface, busca e navegação em subpastas.

## Funcionalidades

- **Integração Dinâmica com Google Drive API v3:** Lista automaticamente arquivos, versões, tamanhos reais e links diretos de download das pastas configuradas.
- **Navegação em Subpastas com Breadcrumbs:** Carregamento sob demanda de subdiretórios (como pastas de versões) sem recarregar a página, mantendo histórico de navegação.
- **Busca Profunda em Tempo Real:** Filtro no backend com *debounce* de 300ms que pesquisa por nome de categoria, versão ou nome de arquivo interno, abrindo a tabela diretamente quando encontra correspondência específica.
- **Cache em Memória (TTL):** Armazena o catálogo em cache por 5 minutos para reduzir latência e economizar cota da API do Google, com botão de sincronização manual.
- **Tema Claro / Escuro:** Alternância de tema com *Tailwind CSS* e persistência via `localStorage` sem flash de tela ao carregar.

## Camadas de Segurança Aplicadas

- **Controle de Acesso por Sub-rede:** Middleware de inspeção de IP que restringe o acesso apenas ao `localhost` e à faixa de rede local definida em `ALLOWED_SUBNET`.
- **Prevenção contra Query Injection e Path Traversal:** Validação estrita dos IDs de pastas via Regex (`/^[a-zA-Z0-9_-]{10,60}$/`) antes de qualquer consulta à API, além de `dotfiles: 'deny'` nos arquivos estáticos.
- **Hardening HTTP:** Uso do `helmet`, remoção do cabeçalho `X-Powered-By`, CORS restrito às origens autorizadas e limite de requisições por IP com `express-rate-limit`.
- **Gestão de Segredos:** Separação total entre código-fonte e dados sensíveis via `.env`, `categories.json` e `credentials.json` (bloqueados no `.gitignore`).

## Tecnologias Utilizadas

- **Backend:** Node.js, Express, `googleapis`, `dotenv`, `helmet`, `express-rate-limit`
- **Frontend:** HTML5, JavaScript (Vanilla), Tailwind CSS (CDN), FontAwesome

## Como Executar (Modo Demonstração)

Para testar a aplicação imediatamente sem precisar configurar a API do Google Drive:

```bash
# 1. Clone o repositório
git clone [https://github.com/seu-usuario/portal-instaladores.git](https://github.com/seu-usuario/portal-instaladores.git)
cd portal-instaladores

# 2. Instale as dependências
npm install

# 3. Inicie o servidor
node server.js
```

Acesse `http://localhost:3000` no navegador. O terminal indicará que o servidor iniciou em **Modo Demo**.

## Configuração para Produção (Google Drive API)

1. No **Google Cloud Console**, crie um projeto, ative a **Google Drive API** e gere uma chave JSON de uma **Service Account**.
2. Salve o arquivo baixado como `credentials.json` na raiz do projeto (ou em uma pasta segura do sistema apontada no `.env`).
3. Compartilhe as pastas desejadas no Google Drive com o e-mail da Service Account com permissão de **Leitor (Viewer)**.
4. Crie seus arquivos de configuração a partir dos modelos:
   ```bash
   cp .env.example .env
   cp categories.example.json categories.json
   ```
5. Preencha o `.env` com a sua faixa de IP (`ALLOWED_SUBNET`) e endereço (`HOST_URL`), e substitua os `folderId` reais no `categories.json`.
6. Reinicie o servidor com `node server.js`.

## Estrutura do Projeto

```text
portal-instaladores/
├── public/
│   ├── icone.jpg
│   └── index.html
├── .env.example
├── .gitignore
├── categories.example.json
├── package.json
├── README.md
└── server.js
```