"""
db.py — Conexão com PostgreSQL e cache em memória.
"""

import time
import logging
from datetime import datetime

import psycopg2
import psycopg2.extras

from config import config

logger = logging.getLogger("si_dashboard")

_cache: dict = {"data": None, "fetched_at": 0.0}


def get_connection():
    return psycopg2.connect(
        host=config.DB_HOST,
        port=config.DB_PORT,
        dbname=config.DB_NAME,
        user=config.DB_USER,
        password=config.DB_PASSWORD,
        options=config.DB_OPTIONS,
        connect_timeout=10,
    )


def get_cache_status() -> dict:
    if _cache["data"] is None:
        return {"count": 0, "fetched_at": None, "age_seconds": None}
    age = int(time.time() - _cache["fetched_at"])
    return {
        "count": len(_cache["data"]),
        "fetched_at": datetime.fromtimestamp(_cache["fetched_at"]).isoformat(),
        "age_seconds": age,
    }


def testar_conexao() -> bool:
    try:
        conn = get_connection()
        conn.close()
        logger.info("Conexão com o banco estabelecida com sucesso.")
        return True
    except Exception as e:
        logger.error(f"Falha na conexão: {e}")
        return False


SQL = """
SELECT
    si.cod_si                                   AS "Cod SI",
    si.cod_si_aproveitamento                    AS "Cod SI Aproveitamento",
    si.desc_numero_si                           AS "Número SI",
    si.data_inicio                              AS "Data Início",
    si.data_fim                                 AS "Data Fim",
    si.desc_si_natureza                         AS "Complexidade",
    si.desc_servico                             AS "Descrição da Atividade",
    si.cod_equipe_direito_modificacao           AS "Direito Mod.",
    CASE
        WHEN si.cod_equipe_direito_modificacao = 'COG'     THEN 'Em Tempo Real'
        WHEN si.cod_equipe_direito_modificacao = 'PRE-POS' THEN 'Em Pré Operação'
        ELSE si.cod_equipe_direito_modificacao
    END                                         AS "Status",
    si.desc_si_estado                           AS "Fase",
    CASE
        WHEN si.cod_si_aproveitamento IS NULL          THEN 'SI Principal'
        WHEN si_principal.desc_numero_si IS NOT NULL   THEN CONCAT('Aproveitamento da SI ', si_principal.desc_numero_si)
        ELSE CONCAT('Aproveitamento da SI ', CAST(si.cod_si_aproveitamento AS VARCHAR))
    END                                         AS "Principal",
    CASE
        WHEN at.desc_area = 'COMPLEXO EÓLICO BOM JARDIM DA SERRA' THEN 'Bom Jardim da Serra'
        WHEN at.desc_area = 'COMPLEXO EÓLICO PAPAGAIOS'           THEN 'Papagaios'
        WHEN at.desc_area = 'COMPLEXO EÓLICO MORGADO'             THEN 'Morgado'
        WHEN at.desc_area = 'COMPLEXO EÓLICO ÁGUA DOCE'           THEN 'Água Doce'
        WHEN at.desc_area = 'COMPLEXO EÓLICO QUIXABA'             THEN 'Quixaba'
        ELSE at.desc_area
    END                                         AS "Complexo",
    CONCAT(eq.cod_instalacao, ' - ', eq.desc_localizacao) AS "Equipamento",
    NULLIF(
        BTRIM(REGEXP_REPLACE(REGEXP_REPLACE(COALESCE(resp.nome_funcionario, ''), '^[^[:alpha:]]+', ''), '\s+', ' ', 'g')),
        ''
    )                                                   AS "Responsável",
    NULLIF(
        BTRIM(REGEXP_REPLACE(REGEXP_REPLACE(COALESCE(subs.nome_funcionario, ''), '^[^[:alpha:]]+', ''), '\s+', ' ', 'g')),
        ''
    )                                                   AS "Substituto",
    NULLIF(BTRIM(resp.cod_equipe), '')                  AS "Equipe Resp.",
    si.desc_condicao_recebimento                AS "Cond. Recebimento",
    si.text_condicao_recebimento                AS "Text Recebimento",
    si.desc_condicao_exigida_si                 AS "Cond. Exigida",
    si.text_condicao_intervencao                AS "Text Intervenção",
    si.desc_condicao_devolucao                  AS "Cond. Devolução",
    si.text_condicao_devolucao                  AS "Text Devolução",
    si.necessidade_aterramentos                 AS "Necessidade Aterramentos",
    si.text_local_aterramento                   AS "Local Aterramento",
    si.text_observacao                          AS "Observação Serviço",
    STRING_AGG(DISTINCT ae.cod_tipo_documento, ', ' ORDER BY ae.cod_tipo_documento) AS "Tipos Documento",
    MIN(ae.data_envio)                          AS "Primeira Data Envio",
    MAX(ae.data_retorno)                        AS "Última Data Retorno",
    STRING_AGG(DISTINCT CASE WHEN ae.flag_aceito IS NOT NULL THEN ae.flag_aceito::TEXT END, ', ') AS "Status Aceite",
    STRING_AGG(DISTINCT ae.cod_agente_ext, ', ') AS "Agentes Externos"

FROM bi_si si
LEFT JOIN bi_si si_principal
       ON si.cod_si_aproveitamento = si_principal.cod_si
LEFT JOIN bi_si_agente_externo ae
       ON si.cod_si = ae.cod_si
LEFT JOIN bi_si_equipamento eq
       ON si.cod_si = eq.cod_si AND eq.principal = 'Sim'
LEFT JOIN bi_ativo at
       ON eq.cod_ativo = at.cod_ativo
LEFT JOIN bi_funcionario resp
       ON si.cod_funcionario_responsavel = resp.cod_funcionario
LEFT JOIN bi_funcionario subs
       ON si.cod_funcionario_substituto = subs.cod_funcionario

WHERE si.desc_si_estado IN ('Em Análise', 'Encaminhada', 'Em Execução', 'Autorizada')
  AND EXTRACT(YEAR FROM si.data_inicio) = EXTRACT(YEAR FROM CURRENT_DATE)

GROUP BY
    si.cod_si, si.desc_numero_si, si.data_inicio, si.data_fim,
    si.desc_si_natureza, si.desc_servico, si.desc_si_estado,
    si.cod_equipe_direito_modificacao, si.cod_si_aproveitamento,
    si_principal.desc_numero_si, at.desc_area,
    eq.cod_instalacao, eq.desc_localizacao,
    resp.nome_funcionario, resp.cod_equipe, subs.nome_funcionario,
    si.desc_condicao_recebimento, si.text_condicao_recebimento,
    si.desc_condicao_exigida_si, si.text_condicao_intervencao,
    si.desc_condicao_devolucao, si.text_condicao_devolucao,
    si.necessidade_aterramentos, si.text_local_aterramento, si.text_observacao

ORDER BY si.desc_si_natureza, si.desc_servico, si.desc_numero_si;
"""


def _serialize(row: dict) -> dict:
    out = {}
    for k, v in row.items():
        if hasattr(v, "isoformat"):
            out[k] = v.isoformat()
        else:
            out[k] = v
    return out


def fetch_sis(force: bool = False) -> dict:
    now = time.time()
    age = now - _cache["fetched_at"]

    if not force and _cache["data"] is not None and age < config.CACHE_TTL:
        return {
            "data": _cache["data"],
            "cached": True,
            "fetched_at": datetime.fromtimestamp(_cache["fetched_at"]).isoformat(),
            "next_refresh_in": int(config.CACHE_TTL - age),
            "count": len(_cache["data"]),
        }

    logger.info("Consultando banco...")
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(SQL)
            rows = [_serialize(dict(r)) for r in cur.fetchall()]

        _cache["data"] = rows
        _cache["fetched_at"] = time.time()
        logger.info(f"{len(rows)} SIs carregadas.")

        return {
            "data": rows,
            "cached": False,
            "fetched_at": datetime.fromtimestamp(_cache["fetched_at"]).isoformat(),
            "next_refresh_in": config.CACHE_TTL,
            "count": len(rows),
        }

    except Exception as e:
        logger.error(
            f"Erro ao conectar ao banco "
            f"{config.DB_HOST}:{config.DB_PORT} "
            f"db={config.DB_NAME} user={config.DB_USER} — "
            f"{type(e).__name__}: {e}"
        )
        if _cache["data"] is not None:
            return {
                "data": _cache["data"],
                "cached": True,
                "error": str(e),
                "fetched_at": datetime.fromtimestamp(_cache["fetched_at"]).isoformat(),
                "next_refresh_in": 0,
                "count": len(_cache["data"]),
            }
        raise

    finally:
        if conn:
            conn.close()


def get_si_history(cod_si) -> list:
    """Histórico de uma SI em bi_si_hist. Carregado só no drawer, nunca no painel."""
    conn = None
    try:
        conn = get_connection()
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(
                """
                SELECT column_name
                FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = 'bi_si_hist'
                ORDER BY ordinal_position
                """
            )
            cols = [r["column_name"] for r in cur.fetchall()]
            if not cols:
                logger.warning("Tabela bi_si_hist não encontrada no schema atual.")
                return []

            safe = [c for c in cols if c.replace("_", "").isalnum()]
            if not safe:
                return []
            order_col = "dthr_historico" if "dthr_historico" in safe else safe[0]
            select_list = ", ".join(f'hist."{c}"' for c in safe)
            cur.execute(
                f"""
                SELECT {select_list}
                FROM bi_si_hist hist
                WHERE hist.cod_si = %s
                ORDER BY hist."{order_col}" DESC
                """,
                (cod_si,),
            )
            return [_serialize(dict(r)) for r in cur.fetchall()]
    except Exception as e:
        logger.error(f"Erro ao buscar histórico da SI {cod_si}: {e}")
        raise
    finally:
        if conn:
            conn.close()
