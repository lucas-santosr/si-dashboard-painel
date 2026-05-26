# SI Dashboard — ENERGIMP

Dashboard web em tempo real para visualização de **Solicitações de Intervenção (SI)** do COG, com dados provenientes do PostgreSQL (Equipament/EQM).

---

## Visão geral

| Item | Descrição |
|------|-----------|
| **Frontend** | SPA em HTML/CSS/JS (`static/index.html`) |
| **Backend** | FastAPI + Uvicorn |
| **Banco** | PostgreSQL (`DB_EQM_BI_ENERGIMP`, schema `EQM_BI_ENERGIMP`) |
| **Cache** | Em memória, refresh automático configurável (padrão: 1 hora) |

---

## Estrutura do projeto

```
si-dashboard/
├── main.py           # API FastAPI, lifespan, auto-refresh, abertura do navegador
├── db.py             # Conexão PostgreSQL, cache e consulta SQL
├── config.py         # Variáveis de ambiente centralizadas
├── static/
│   └── index.html    # Dashboard (UI completa)
├── logs/             # Logs rotativos (gerado em runtime)
├── .env              # Credenciais (não versionado)
├── .env.example      # Modelo de configuração
└── requirements.txt  # Dependências Python
```

---

## Pré-requisitos

- **Python 3.11+** (testado com 3.14)
- Acesso de rede ao servidor PostgreSQL (`DB_HOST`)
- VPN/rede corporativa, se exigido pela infraestrutura
- Navegador moderno (Chrome, Edge, Firefox)

---

## Instalação

### 1. Clonar ou copiar o projeto

```powershell
cd C:\caminho\para\si-dashboard
```

### 2. Criar ambiente virtual

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

### 3. Instalar dependências

```powershell
pip install -r requirements.txt
```

### 4. Configurar variáveis de ambiente

```powershell
copy .env.example .env
```

Edite o `.env` com as credenciais reais:

```env
DB_HOST=10.51.1.150
DB_PORT=5432
DB_NAME=DB_EQM_BI_ENERGIMP
DB_USER=bi_energimp
DB_PASSWORD=sua_senha_aqui
DB_OPTIONS=-c search_path="EQM_BI_ENERGIMP"
CACHE_TTL=3600

APP_HOST=127.0.0.1
APP_PORT=8000
OPEN_BROWSER=true
```

> **Importante:** `DB_NAME` é o **banco** (`DB_EQM_BI_ENERGIMP`), não o schema. O schema é definido via `DB_OPTIONS`. As aspas no `search_path` são obrigatórias por causa do case-sensitive do PostgreSQL.

### 5. Testar conexão com o banco

```powershell
python -c "from db import testar_conexao; testar_conexao()"
```

Saída esperada no log: `Conexão com o banco estabelecida com sucesso.`

---

## Como executar

### Opção recomendada — abre o navegador automaticamente

```powershell
python main.py
```

O servidor sobe em `http://127.0.0.1:8000` e o dashboard abre no navegador padrão.

### Opção alternativa — Uvicorn via CLI

```powershell
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Com `OPEN_BROWSER=true` no `.env`, o navegador também abre na inicialização (funciona com `--reload`; debounce de 30s evita reabrir a cada hot-reload).

### Acesso manual

Se preferir não abrir automaticamente, defina `OPEN_BROWSER=false` no `.env` e acesse:

**http://localhost:8000**

---

## Endpoints da API

| Método | Rota | Descrição |
|--------|------|-----------|
| `GET` | `/` | Dashboard (HTML) |
| `GET` | `/api/sis` | Lista de SIs (usa cache) |
| `GET` | `/api/sis?force=true` | Força nova consulta ao banco |
| `GET` | `/api/health` | Status do serviço e do cache |

### Exemplo — health check

```json
{
  "status": "ok",
  "timestamp": "2026-05-25T17:04:34.123456",
  "cache": {
    "count": 41,
    "fetched_at": "2026-05-25T17:04:34.123456",
    "age_seconds": 120
  }
}
```

- `status: "ok"` — cache populado com dados
- `status: "degraded"` — cache vazio (banco indisponível na inicialização)

---

## Variáveis de ambiente

| Variável | Obrigatória | Padrão | Descrição |
|----------|-------------|--------|-----------|
| `DB_HOST` | Sim | `localhost` | Host do PostgreSQL |
| `DB_PORT` | Não | `5432` | Porta do PostgreSQL |
| `DB_NAME` | Sim | — | Nome do banco (`DB_EQM_BI_ENERGIMP`) |
| `DB_USER` | Sim | — | Usuário do banco |
| `DB_PASSWORD` | Sim | — | Senha do banco |
| `DB_OPTIONS` | Não | `search_path=...` | Opções da conexão (`search_path` do schema) |
| `CACHE_TTL` | Não | `3600` | Intervalo de refresh do cache (segundos) |
| `APP_HOST` | Não | `127.0.0.1` | Host usado na URL do navegador |
| `APP_PORT` | Não | `8000` | Porta do servidor |
| `OPEN_BROWSER` | Não | `true` | Abrir navegador ao iniciar (`false` em produção) |

---

## Funcionamento do cache

1. **Startup:** o servidor carrega SIs do banco (`force=True`).
2. **Requisições `/api/sis`:** retornam cache se ainda válido (`CACHE_TTL`).
3. **Auto-refresh (backend):** task em background atualiza o cache periodicamente.
4. **Frontend:** countdown exibe tempo até próxima atualização; botão **↺ ATUALIZAR** força refresh (`force=true`).
5. **Fallback:** se o banco cair, a API serve dados antigos do cache quando disponíveis.

---

## Logs

Logs são gravados em:

```
logs/si-dashboard.log
```

- Rotação automática: 5 MB por arquivo, máximo 3 arquivos
- Encoding UTF-8
- Também exibidos no console durante desenvolvimento

---

## Solução de problemas

### Erro `no pg_hba.conf entry`

O PostgreSQL recusou a conexão. Verifique:

- VPN/rede corporativa ativa
- `DB_NAME` correto (`DB_EQM_BI_ENERGIMP`, não o nome do schema)
- Credenciais no `.env`
- Liberação de IP junto ao DBA, se necessário

### Erro `relation "bi_si" does not exist`

O `search_path` está incorreto. Use:

```env
DB_OPTIONS=-c search_path="EQM_BI_ENERGIMP"
```

(as aspas são obrigatórias)

### Servidor sobe, mas navegador não abre

- Confirme `OPEN_BROWSER=true` no `.env`
- Abra manualmente: http://localhost:8000
- Em ambientes headless (servidor sem GUI), defina `OPEN_BROWSER=false`

### API retorna 503

Banco indisponível e cache vazio. Teste:

```powershell
python -c "from db import testar_conexao; testar_conexao()"
```

### Porta 8000 em uso

Altere no `.env`:

```env
APP_PORT=8080
```

---

## Deploy em produção (orientações)

- Defina `OPEN_BROWSER=false`
- Use um process manager (systemd, NSSM, Docker)
- Não versione o `.env`
- Restrinja acesso à rede interna
- Exemplo sem reload:

```powershell
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

---

## Dependências

```
fastapi==0.136.1
uvicorn[standard]==0.47.0
psycopg2-binary==2.9.12
python-dotenv==1.2.2
```

---

## Licença / uso interno

Projeto de uso interno — ENERGIMP / COG.
