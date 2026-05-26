# Logging — Design Spec
**Data:** 2026-05-24
**Escopo:** Backend — arquivo rotativo de logs

## Objetivo
Persistir logs de erro e informação em arquivo para facilitar investigação e debug sem depender apenas do console.

## Solução

### Arquivo de log
- Caminho: `logs/si-dashboard.log` (relativo ao diretório do projeto)
- Rotação automática: 5 MB por arquivo, máximo 3 arquivos (`si-dashboard.log`, `.log.1`, `.log.2`)
- Encoding: UTF-8
- Formato: `YYYY-MM-DD HH:MM:SS  LEVEL     nome_logger  mensagem`

### Configuração (`main.py`)
`RotatingFileHandler` adicionado ao root logger na inicialização do módulo, antes de qualquer evento ser emitido.

### Mensagens de erro enriquecidas (`db.py`)
Erros de conexão incluem: host, porta, nome do banco, usuário e tipo da exceção Python — evitando sessões de debug como a do pg_hba.conf onde o contexto ficava implícito.

### Exemplo de linha no log
```
2026-05-24 17:45:01  ERROR     si_dashboard  Erro ao conectar ao banco 10.51.1.150:5432 db=EQM_BI_ENERGIMP user=bi_energimp — OperationalError: FATAL: no pg_hba.conf entry for host "10.85.11.20"
```

## O que não foi feito (YAGNI)
- Sem endpoint `/api/logs` (não solicitado)
- Sem painel no frontend (não solicitado)
- Sem JSON estruturado (não necessário para uso manual)
- Sem log de queries SQL (overhead desnecessário)
