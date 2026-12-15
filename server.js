require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { google } = require('googleapis');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST_URL = process.env.HOST_URL || `http://localhost:${PORT}`;
const KEYFILEPATH = process.env.GOOGLE_APPLICATION_CREDENTIALS || path.join(__dirname, 'credentials.json');
const CATEGORIES_FILE = path.join(__dirname, 'categories.json');

// Tipos MIME permitidos para visualização direta no navegador (exclui SVG por segurança)
const ALLOWED_PREVIEW_MIMES = {
    'application/pdf': 'application/pdf',
    'image/jpeg': 'image/jpeg',
    'image/jpg': 'image/jpeg',
    'image/png': 'image/png',
    'image/webp': 'image/webp',
    'image/gif': 'image/gif'
};

const IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);

// Verifica se o ambiente possui credenciais e categorias reais configuradas
const hasCredentials = fs.existsSync(KEYFILEPATH);
const hasLocalCategories = fs.existsSync(CATEGORIES_FILE);
const IS_DEMO_MODE = !hasCredentials || !hasLocalCategories;

if (IS_DEMO_MODE) {
    console.log('⚠️ Credenciais ou categories.json não encontrados. Iniciando em MODO DEMO (dados fictícios).');
}

// 1. Oculta cabeçalho 'X-Powered-By: Express' e aplica cabeçalhos de segurança HTTP
app.disable('x-powered-by');
app.use(helmet({
    contentSecurityPolicy: false // Mantém compatibilidade com os scripts CDN do Tailwind e FontAwesome
}));

// 2. Controle de Acesso por IP (Permite apenas localhost e a faixa da rede local)
const ALLOWED_SUBNET = process.env.ALLOWED_SUBNET || '192.168.';
app.use((req, res, next) => {
    const clientIp = req.ip || req.socket.remoteAddress || '';
    const isLocalhost = clientIp === '::1' || clientIp === '127.0.0.1' || clientIp === '::ffff:127.0.0.1';
    const isLan = clientIp.includes(ALLOWED_SUBNET) || clientIp.startsWith('::ffff:10.') || clientIp.startsWith('::ffff:192.168.');

    if (!isLocalhost && !isLan) {
        console.warn(`[ACESSO BLOQUEADO] Tentativa de conexão de IP não autorizado: ${clientIp}`);
        return res.status(403).json({ error: 'Acesso negado: dispositivo fora da rede autorizada.' });
    }
    next();
});

// 3. CORS Restrito apenas às origens autorizadas
const ALLOWED_ORIGINS = [
    HOST_URL,
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`
];

app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        res.header('Access-Control-Allow-Origin', origin || ALLOWED_ORIGINS[0]);
        res.header('Access-Control-Allow-Methods', 'GET');
        res.header('Access-Control-Allow-Headers', 'Content-Type, Accept');
        return next();
    }
    return res.status(403).json({ error: 'Origem bloqueada pela política de CORS.' });
});

// 4. Rate Limiting nas rotas da API
const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 100,
    message: { error: 'Muitas requisições deste computador. Aguarde um momento.' }
});
app.use('/api/', apiLimiter);

// 5. Servir arquivos estáticos com bloqueio contra Path Traversal e dotfiles
const PUBLIC_DIR = path.resolve(__dirname, 'public');
app.use(express.static(PUBLIC_DIR, {
    dotfiles: 'deny',
    index: ['index.html'],
    redirect: false
}));
app.use(express.json({ limit: '10kb' }));

// 6. Autenticação Google Drive (inicializada apenas fora do Modo Demo)
let drive = null;
if (!IS_DEMO_MODE) {
    const auth = new google.auth.GoogleAuth({
        keyFile: KEYFILEPATH,
        scopes: ['https://www.googleapis.com/auth/drive.readonly'],
    });
    drive = google.drive({ version: 'v3', auth });
}

// Dados fictícios usados automaticamente no Modo Demo (Portfólio)
const DEMO_CATEGORIES = {
    systems: [
        { id: 1, name: "Sistema ERP", description: "Instaladores principais e backups de base padrão (Modo Demo).", icon: "fa-solid fa-boxes-stacked", color: "text-green-600", bg: "bg-green-100", folderId: "demo_folder_erp_01" },
        { id: 2, name: "Frente de Caixa (PDV)", description: "Módulos e atualizações para terminais de caixa.", icon: "fa-solid fa-cash-register", color: "text-red-600", bg: "bg-red-100", folderId: "demo_folder_pdv_02" },
        { id: 3, name: "Drivers de Impressão", description: "Drivers térmicos e utilitários de spooler.", icon: "fa-solid fa-print", color: "text-purple-600", bg: "bg-purple-100", folderId: "demo_folder_drv_03" }
    ],
    tools: [
        { id: 101, name: "Scripts de Diagnóstico", description: "Utilitários para validação de banco de dados e rede.", icon: "fa-solid fa-shield-halved", color: "text-indigo-600", bg: "bg-indigo-100", folderId: "demo_folder_scr_04" },
        { id: 102, name: "Layouts e Relatórios", description: "Modelos padronizados de etiquetas e cupons.", icon: "fa-solid fa-pen-ruler", color: "text-blue-600", bg: "bg-blue-100", folderId: "demo_folder_lay_05" }
    ],
    documents: [
        { id: 201, name: "Manuais e Procedimentos", description: "Guias operacionais e checklists para atendimento técnico.", icon: "fa-solid fa-file-signature", color: "text-emerald-600", bg: "bg-emerald-100", folderId: "demo_folder_doc_06" },
        { id: 202, name: "Banco de Dados", description: "Consultas SQL e orientações de manutenção preventiva.", icon: "fa-solid fa-database", color: "text-indigo-600", bg: "bg-indigo-100", folderId: "demo_folder_doc_07" }
    ]
};

const DEMO_FILES = {
    demo_folder_erp_01: [
        { id: "demo_sub_erp_v250", isFolder: true, isOnlineDoc: false, isPdf: false, isImage: false, version: "v2.5.0", filename: "v2.5.0", size: "Subpasta", directLink: "#" },
        { id: "demo_file_erp_bak", isFolder: false, isOnlineDoc: false, isPdf: false, isImage: false, version: "-", filename: "BASE_PADRAO_DEMO.backup", size: "12.4 MB", directLink: "#" }
    ],
    demo_sub_erp_v250: [
        { id: "demo_file_erp_exe", isFolder: false, isOnlineDoc: false, isPdf: false, isImage: false, version: "v2.5.0", filename: "Instalador_ERP_v2.5.0.exe", size: "184.2 MB", directLink: "#" },
        { id: "demo_file_erp_pdf", isFolder: false, isOnlineDoc: false, isPdf: true, isImage: false, version: "v2.5.0", filename: "Notas_da_Versao_2.5.0.pdf", size: "1.8 MB", directLink: "#" }
    ],
    demo_folder_pdv_02: [
        { id: "demo_file_pdv_42", isFolder: false, isOnlineDoc: false, isPdf: false, isImage: false, version: "v4.2.1", filename: "Instalador_PDV_v4.2.1.exe", size: "96.5 MB", directLink: "#" }
    ],
    demo_folder_drv_03: [
        { id: "demo_file_drv_80", isFolder: false, isOnlineDoc: false, isPdf: false, isImage: false, version: "v1.4", filename: "Driver_Termica_80mm_v1.4.zip", size: "18.9 MB", directLink: "#" }
    ],
    demo_folder_scr_04: [
        { id: "demo_file_scr_sql", isFolder: false, isOnlineDoc: false, isPdf: false, isImage: false, version: "-", filename: "Verificador_Integridade_DB.sql", size: "42 KB", directLink: "#" }
    ],
    demo_folder_lay_05: [
        { id: "demo_file_lay_zip", isFolder: false, isOnlineDoc: false, isPdf: false, isImage: false, version: "2026", filename: "Pacote_Etiquetas_2026.zip", size: "4.3 MB", directLink: "#" },
        { id: "demo_file_lay_png", isFolder: false, isOnlineDoc: false, isPdf: false, isImage: true, version: "-", filename: "Modelo_Etiqueta_Exemplo.png", size: "320 KB", directLink: "#" }
    ],
    demo_folder_doc_06: [
        { id: "demo_file_doc_01", isFolder: false, isOnlineDoc: false, isPdf: true, isImage: false, version: "v1.0", filename: "Guia_Atendimento_Padrao.pdf", size: "2.1 MB", directLink: "#" },
        { id: "demo_file_doc_02", isFolder: false, isOnlineDoc: true, isPdf: false, isImage: false, version: "-", filename: "Checklist_Implantacao_Online", size: "Doc. Online", directLink: "#" }
    ],
    demo_folder_doc_07: [
        { id: "demo_file_doc_03", isFolder: false, isOnlineDoc: false, isPdf: true, isImage: false, version: "v2.0", filename: "Manual_Backup_e_Restore.pdf", size: "3.4 MB", directLink: "#" }
    ]
};

// Carrega categorias locais (privadas) ou usa as de demonstração
function loadCategoriesConfig() {
    if (IS_DEMO_MODE) return DEMO_CATEGORIES;
    try {
        return JSON.parse(fs.readFileSync(CATEGORIES_FILE, 'utf-8'));
    } catch (error) {
        console.error('Erro ao ler categories.json. Usando Modo Demo:', error.message);
        return DEMO_CATEGORIES;
    }
}

const CATEGORIES_CONFIG = loadCategoriesConfig();

// Validador contra Path Traversal / Query Injection nos IDs do Google Drive
function isValidDriveId(id) {
    return typeof id === 'string' && /^[a-zA-Z0-9_-]{10,60}$/.test(id);
}

function formatBytes(bytes) {
    if (!bytes) return "-";
    const num = parseInt(bytes, 10);
    if (isNaN(num) || num === 0) return "-";
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(num) / Math.log(k));
    return parseFloat((num / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function extractVersion(filename) {
    const match = filename.match(/v?\d+\.\d+(\.\d+)*/i) || filename.match(/v\d+/i);
    return match ? match[0] : "-";
}

async function listDriveFiles(folderId) {
    if (!isValidDriveId(folderId) || folderId.startsWith("COLAR_")) return [];

    if (IS_DEMO_MODE) {
        return DEMO_FILES[folderId] || [];
    }

    try {
        const res = await drive.files.list({
            q: `'${folderId}' in parents and trashed = false`,
            fields: 'files(id, name, size, mimeType, webContentLink, webViewLink)',
            orderBy: 'name desc',
            pageSize: 100,
            supportsAllDrives: true,
            includeItemsFromAllDrives: true
        });

        return (res.data.files || []).map(file => {
            const lowerName = (file.name || '').toLowerCase();
            const isFolder = file.mimeType === 'application/vnd.google-apps.folder';
            const isOnlineDoc = Boolean(file.mimeType && file.mimeType.startsWith('application/vnd.google-apps.') && !isFolder);
            const isPdf = file.mimeType === 'application/pdf' || lowerName.endsWith('.pdf');
            const isImage = Boolean(
                IMAGE_MIMES.has(file.mimeType) ||
                /\.(jpe?g|png|webp|gif)$/i.test(lowerName)
            );

            return {
                id: file.id,
                isFolder: isFolder,
                isOnlineDoc: isOnlineDoc,
                isPdf: isPdf,
                isImage: isImage,
                version: extractVersion(file.name),
                filename: file.name,
                size: isFolder ? 'Subpasta' : (isOnlineDoc ? 'Doc. Online' : formatBytes(file.size)),
                directLink: file.webContentLink || file.webViewLink
            };
        });
    } catch (error) {
        console.error(`Erro ao acessar a pasta [${folderId}]:`, error.message);
        return [];
    }
}

let catalogCache = null;
let lastCacheTime = 0;
const CACHE_TTL = 5 * 60 * 1000;

async function getFullCatalog(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && catalogCache && (now - lastCacheTime < CACHE_TTL)) {
        return catalogCache;
    }

    const populateCategory = async (item) => {
        const files = await listDriveFiles(item.folderId);
        return {
            ...item,
            driveLink: !IS_DEMO_MODE && isValidDriveId(item.folderId) && !item.folderId.startsWith("COLAR_")
                ? `https://drive.google.com/drive/folders/${item.folderId}`
                : "#",
            files
        };
    };

    const [systems, tools, documents] = await Promise.all([
        Promise.all((CATEGORIES_CONFIG.systems || []).map(populateCategory)),
        Promise.all((CATEGORIES_CONFIG.tools || []).map(populateCategory)),
        Promise.all((CATEGORIES_CONFIG.documents || []).map(populateCategory))
    ]);

    catalogCache = { systems, tools, documents };
    lastCacheTime = now;
    return catalogCache;
}

app.get('/api/folder/:folderId', async (req, res) => {
    try {
        const { folderId } = req.params;
        if (!isValidDriveId(folderId)) {
            return res.status(400).json({ error: 'ID de pasta inválido.' });
        }
        const files = await listDriveFiles(folderId);
        res.json({ files });
    } catch (error) {
        console.error('Erro na rota /api/folder:', error.message);
        res.status(500).json({ error: 'Falha ao buscar subpasta.' });
    }
});

app.get('/api/catalog', async (req, res) => {
    try {
        const searchQuery = String(req.query.q || '').trim().toLowerCase().slice(0, 100);
        const refresh = req.query.refresh === 'true';
        const data = await getFullCatalog(refresh);

        if (!searchQuery) {
            return res.json(data);
        }

        const filterGroup = (group) => group.map(category => {
            const matchesCategory = category.name.toLowerCase().includes(searchQuery) ||
                                    (category.description && category.description.toLowerCase().includes(searchQuery));

            const matchingFiles = (category.files || []).filter(f =>
                f.filename.toLowerCase().includes(searchQuery) ||
                f.version.toLowerCase().includes(searchQuery)
            );

            if (matchesCategory) {
                return category;
            } else if (matchingFiles.length > 0) {
                return { ...category, files: matchingFiles };
            }
            return null;
        }).filter(Boolean);

        res.json({
            systems: filterGroup(data.systems || []),
            tools: filterGroup(data.tools || []),
            documents: filterGroup(data.documents || [])
        });
    } catch (error) {
        console.error('Erro na rota /api/catalog:', error.message);
        res.status(500).json({ error: 'Falha ao carregar catálogo.' });
    }
});

// Rota de visualização inline de PDFs e Imagens do Google Drive
app.get('/api/preview/:fileId', async (req, res) => {
    try {
        const { fileId } = req.params;
        if (!isValidDriveId(fileId)) {
            return res.status(400).json({ error: 'ID de arquivo inválido.' });
        }

        if (IS_DEMO_MODE) {
            return res.status(404).send('Visualização de arquivos indisponível no Modo Demo.');
        }

        const meta = await drive.files.get({
            fileId,
            fields: 'name, mimeType',
            supportsAllDrives: true
        });

        const contentType = ALLOWED_PREVIEW_MIMES[meta.data.mimeType];
        if (!contentType) {
            return res.status(400).json({ error: 'Visualização direta permitida apenas para PDFs e imagens (JPG, PNG, WEBP, GIF).' });
        }

        const originalName = meta.data.name || 'arquivo';
        const asciiName = originalName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '');
        const encodedName = encodeURIComponent(originalName);

        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Disposition', `inline; filename="${asciiName}"; filename*=UTF-8''${encodedName}`);

        const fileStream = await drive.files.get(
            { fileId, alt: 'media', supportsAllDrives: true },
            { responseType: 'stream' }
        );

        fileStream.data
            .on('error', (err) => {
                console.error(`Erro no stream do arquivo [${fileId}]:`, err.message);
                if (!res.headersSent) {
                    res.status(500).send('Erro ao carregar o arquivo.');
                }
            })
            .pipe(res);
    } catch (error) {
        console.error('Erro na rota /api/preview:', error.message);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Falha ao abrir o arquivo.' });
        }
    }
});

// Bloqueia qualquer outra rota não mapeada
app.use((req, res) => {
    res.status(404).json({ error: 'Rota não encontrada.' });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🔒 Servidor seguro rodando em: ${HOST_URL}`);
});