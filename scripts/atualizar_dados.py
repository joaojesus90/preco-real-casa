"""
Recolhe da API pública do INE os indicadores usados pela página e grava
data/precos.json.

Todos os valores vêm de escrituras reais (IMT/IMI da Autoridade Tributária,
tratados pelo INE), exceto a avaliação bancária, que vem do inquérito do INE
às avaliações feitas no âmbito de pedidos de crédito à habitação.

Indicadores (ver README para a descrição completa):
  0012234  Mediana €/m² das vendas, últimos 12 meses, por freguesia e categoria (trimestral)
  0014363  N.º de vendas, últimos 12 meses (trimestral)
  0012241  Mediana €/m² das vendas, últimos 12 meses, por tipologia (trimestral)
  0013042  Quartis do €/m² das vendas por concelho (anual)
  0012248  Mediana da avaliação bancária €/m² por concelho e tipo de construção (mensal)

Os códigos das categorias (períodos, tipologias, etc.) são lidos dos
metadados de cada indicador, não estão escritos à mão no código.

Corre com:  python -m scripts.atualizar_dados
"""
from __future__ import annotations

import json
import logging
import os
import re
import sys
import time
from datetime import datetime, timezone

import requests

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("atualizar_dados")

URL_DADOS = "https://www.ine.pt/ine/json_indicador/pindica.jsp"
URL_META = "https://www.ine.pt/ine/json_indicador/pindicaMeta.jsp"
URL_PUBLICO = "https://www.ine.pt/xurl/indx/{}/PT"

# Alguns servidores recusam o user-agent por omissão da biblioteca requests.
CABECALHOS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json",
}

IND_MEDIANA = "0012234"
IND_VENDAS = "0014363"
IND_TIPOLOGIA = "0012241"
IND_QUARTIS = "0013042"
IND_AVALIACAO = "0012248"

N_TRIMESTRES = 8  # histórico mostrado no gráfico de evolução
CATEGORIAS = {"Total": "total", "Novos": "novos", "Existentes": "existentes"}


# --------------------------------------------------------------------------- API

def _get_json(url: str, params: dict, tentativas: int = 4) -> list:
    erro = None
    for i in range(tentativas):
        try:
            r = requests.get(url, params=params, headers=CABECALHOS, timeout=60)
            r.raise_for_status()
            return r.json()
        except (requests.RequestException, ValueError) as e:  # ValueError: JSON inválido
            erro = e
            espera = 2 ** i
            log.warning("Falhou %s %s (%s). Nova tentativa em %ss", url, params, e, espera)
            time.sleep(espera)
    raise RuntimeError(f"INE indisponível para {params}: {erro}")


def _verificar_sucesso(registo: dict, varcd: str) -> None:
    sucesso = registo.get("Sucesso", {})
    if "Falso" in sucesso:
        msg = sucesso["Falso"][0].get("Msg", "erro desconhecido")
        raise RuntimeError(f"INE devolveu erro para {varcd}: {msg}")


def obter_metadados(varcd: str) -> dict:
    registo = _get_json(URL_META, {"varcd": varcd, "lang": "PT"})[0]
    _verificar_sucesso(registo, varcd)
    return registo


def categorias(meta: dict) -> dict[str, list[dict]]:
    """Devolve {dim_num: [categoria, ...]} ordenado por categ_ord.

    O INE não é consistente na forma de Categoria_Dim (objeto com chaves
    Dim_Num{n}_{cat_id}, listas aninhadas, etc.), por isso percorremos a
    estrutura e reconhecemos as categorias pelos campos que têm. A dimensão
    vem de 'dim_num' quando existe, ou do nome da chave/contentor pai.
    """
    cats: dict[str, list[dict]] = {}

    def dim_da_chave(k: str):
        m = re.match(r"(?i)dim_?num_?(\d+)", k)
        return m.group(1) if m else (k if re.fullmatch(r"\d+", k) else None)

    def percorrer(no, dica):
        if isinstance(no, dict):
            if ("cat_id" in no or "categ_cod" in no) and "categ_dsg" in no:
                dim = str(no.get("dim_num") or dica or "")
                cats.setdefault(dim, []).append(no)
                return
            if "dim_num" in no:
                dica = str(no["dim_num"])
            for k, v in no.items():
                percorrer(v, dim_da_chave(str(k)) or dica)
        elif isinstance(no, list):
            for x in no:
                percorrer(x, dica)

    dims = meta.get("Dimensoes", {})
    percorrer(dims.get("Categoria_Dim", dims), None)
    if "1" not in cats:
        amostra = json.dumps(dims, ensure_ascii=False)[:2000]
        raise RuntimeError(f"Estrutura de metadados inesperada. Dimensões: {sorted(cats)}. Amostra: {amostra}")
    for lista in cats.values():
        lista.sort(key=lambda c: int(c.get("categ_ord") or 0))
    return cats


def ultimos_periodos(meta: dict, n: int) -> list[dict]:
    return categorias(meta)["1"][-n:]


def obter_dados(varcd: str, periodo_id: str) -> tuple[str, list[dict], dict]:
    """Pede um período de um indicador (todas as geografias e categorias)."""
    registo = _get_json(
        URL_DADOS, {"op": "2", "varcd": varcd, "Dim1": periodo_id, "lang": "PT"}
    )[0]
    _verificar_sucesso(registo, varcd)
    dados = registo.get("Dados", {})
    if not dados:
        return "", [], registo
    rotulo, linhas = next(iter(dados.items()))
    return rotulo, linhas, registo


def valor_numerico(linha: dict) -> float | None:
    """O INE omite 'valor' quando o dado é confidencial ou tem poucas vendas."""
    v = linha.get("valor")
    if v in (None, "", "x", "-", "..", "§"):
        return None
    try:
        return float(str(v).replace(" ", "").replace(",", "."))
    except ValueError:
        return None


# --------------------------------------------------------------------------- Construção

def construir_geografia(meta_mediana: dict) -> dict:
    """Concelhos (nível 5) e freguesias (nível 6) do indicador principal."""
    geo = {}
    cats = categorias(meta_mediana)
    if "2" not in cats:
        raise RuntimeError(f"Metadados sem dimensão geográfica: {sorted(cats)}")
    for c in cats["2"]:
        nivel = str(c.get("categ_nivel"))
        codigo = c.get("categ_cod") or c.get("cat_id")
        if nivel == "5":
            geo[codigo] = {"nome": c["categ_dsg"], "tipo": "concelho"}
        elif nivel == "6":
            geo[codigo] = {"nome": c["categ_dsg"], "tipo": "freguesia", "concelho": codigo[:7]}
    # Garante que cada freguesia aponta para um concelho existente
    for codigo, g in list(geo.items()):
        if g["tipo"] == "freguesia" and g["concelho"] not in geo:
            log.warning("Freguesia %s sem concelho %s nos metadados", codigo, g["concelho"])
    return geo


def recolher_mediana(meta: dict, geo: dict) -> tuple[dict, list[str]]:
    """{geocod: {total|novos|existentes: [valor por trimestre]}} e rótulos dos trimestres."""
    periodos = ultimos_periodos(meta, N_TRIMESTRES)
    rotulos = []
    serie: dict[str, dict[str, list]] = {}
    for i, p in enumerate(periodos):
        rotulo, linhas, _ = obter_dados(IND_MEDIANA, p["cat_id"])
        rotulos.append(rotulo or p["categ_dsg"])
        for l in linhas:
            cod = l.get("geocod")
            if cod not in geo:
                continue
            chave = CATEGORIAS.get(l.get("dim_3_t", "").strip())
            if not chave:
                continue
            s = serie.setdefault(cod, {k: [None] * len(periodos) for k in CATEGORIAS.values()})
            s[chave][i] = valor_numerico(l)
        log.info("Mediana %s: %d linhas", rotulo, len(linhas))
    return serie, rotulos


def recolher_simples(varcd: str, geo: dict, n: int = 1) -> tuple[dict, list[str]]:
    """Indicador só com geografia (ex.: n.º de vendas). Devolve {geocod: [valores]}."""
    meta = obter_metadados(varcd)
    periodos = ultimos_periodos(meta, n)
    rotulos, serie = [], {}
    for i, p in enumerate(periodos):
        rotulo, linhas, _ = obter_dados(varcd, p["cat_id"])
        rotulos.append(rotulo or p["categ_dsg"])
        for l in linhas:
            cod = l.get("geocod")
            if cod in geo:
                serie.setdefault(cod, [None] * len(periodos))[i] = valor_numerico(l)
    return serie, rotulos


def recolher_por_categoria(varcd: str, geo: dict) -> tuple[dict, str]:
    """Último período, por geografia e categoria (dim_3_t). {geocod: {categoria: valor}}."""
    meta = obter_metadados(varcd)
    p = ultimos_periodos(meta, 1)[0]
    rotulo, linhas, _ = obter_dados(varcd, p["cat_id"])
    out: dict[str, dict] = {}
    for l in linhas:
        cod = l.get("geocod")
        if cod not in geo:
            continue
        v = valor_numerico(l)
        if v is not None:
            out.setdefault(cod, {})[l.get("dim_3_t", "").strip()] = v
    return out, rotulo or p["categ_dsg"]


def construir(agora: datetime | None = None) -> dict:
    agora = agora or datetime.now(timezone.utc)
    meta_mediana = obter_metadados(IND_MEDIANA)
    geo = construir_geografia(meta_mediana)
    log.info("Geografia: %d concelhos/freguesias", len(geo))

    mediana, trimestres = recolher_mediana(meta_mediana, geo)
    vendas, _ = recolher_simples(IND_VENDAS, geo, n=1)
    tipologia, periodo_tip = recolher_por_categoria(IND_TIPOLOGIA, geo)
    quartis_raw, ano_quartis = recolher_por_categoria(IND_QUARTIS, geo)
    avaliacao, mes_avaliacao = recolher_por_categoria(IND_AVALIACAO, geo)

    quartis = {}
    for cod, q in quartis_raw.items():
        q1, q2, q3 = (q.get(f"{n}.º quartil") for n in (1, 2, 3))
        if None not in (q1, q2, q3):
            quartis[cod] = [q1, q2, q3]

    # Só guardamos geografias que têm pelo menos uma mediana publicada.
    com_dados = {c for c, s in mediana.items() if any(v is not None for v in s["total"])}
    concelhos_com_dados = {geo[c].get("concelho", c) for c in com_dados}
    geo_final = {c: g for c, g in geo.items() if c in com_dados or c in concelhos_com_dados}

    return {
        "gerado_em": agora.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "trimestres": trimestres,
        "geo": geo_final,
        "mediana": {c: mediana[c] for c in geo_final if c in mediana},
        "vendas_12m": {c: v[-1] for c, v in vendas.items() if c in geo_final and v[-1] is not None},
        "tipologia": {"periodo": periodo_tip, "valores": {c: v for c, v in tipologia.items() if c in geo_final}},
        "quartis_concelho": {"periodo": ano_quartis, "valores": quartis},
        "avaliacao_bancaria": {"periodo": mes_avaliacao, "valores": {c: v for c, v in avaliacao.items() if c in geo_final}},
        "fontes": {
            "mediana": URL_PUBLICO.format(IND_MEDIANA),
            "vendas": URL_PUBLICO.format(IND_VENDAS),
            "tipologia": URL_PUBLICO.format(IND_TIPOLOGIA),
            "quartis": URL_PUBLICO.format(IND_QUARTIS),
            "avaliacao": URL_PUBLICO.format(IND_AVALIACAO),
        },
    }


def validar(saida: dict) -> None:
    """Falha (e não grava) se o resultado parecer incompleto."""
    n_geo = len(saida["geo"])
    n_freg = sum(1 for g in saida["geo"].values() if g["tipo"] == "freguesia")
    if n_geo < 250 or n_freg < 50:
        raise RuntimeError(f"Resultado suspeito: {n_geo} geografias, {n_freg} freguesias")
    lisboa = saida["mediana"].get("1A01106", {}).get("total", [])
    if not lisboa or lisboa[-1] is None:
        raise RuntimeError("Sem mediana recente para Lisboa: algo correu mal")


def main(pasta: str = "data") -> None:
    saida = construir()
    validar(saida)
    os.makedirs(pasta, exist_ok=True)
    caminho = os.path.join(pasta, "precos.json")
    with open(caminho, "w", encoding="utf-8") as f:
        json.dump(saida, f, ensure_ascii=False, separators=(",", ":"))
    log.info("Gravado %s (%d geografias, último trimestre: %s)",
             caminho, len(saida["geo"]), saida["trimestres"][-1])


if __name__ == "__main__":
    try:
        main(sys.argv[1] if len(sys.argv) > 1 else "data")
    except Exception as e:  # noqa: BLE001
        log.error("%s", e)
        sys.exit(1)
