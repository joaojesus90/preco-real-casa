"""Testes do script de recolha, com respostas do INE simuladas no formato real da API."""
from datetime import datetime, timezone

import pytest

from scripts import atualizar_dados as ad


def _cat(dim, cid, dsg, ordem, nivel="1"):
    return [{"dim_num": str(dim), "cat_id": cid, "categ_cod": cid, "categ_dsg": dsg,
             "categ_ord": str(ordem), "categ_nivel": str(nivel)}]


def _meta(periodos, geos=(), dim3=()):
    cats = {}
    for i, (cid, dsg) in enumerate(periodos):
        cats[f"Dim_Num1_{cid}"] = _cat(1, cid, dsg, i + 1)
    for i, (cod, dsg, nivel) in enumerate(geos):
        cats[f"Dim_Num2_{cod}"] = _cat(2, cod, dsg, i + 1, nivel)
    for i, (cid, dsg) in enumerate(dim3):
        cats[f"Dim_Num3_{cid}"] = _cat(3, cid, dsg, i + 1)
    return [{"IndicadorCod": "x", "Dimensoes": {"Descricao_Dim": [], "Categoria_Dim": cats},
             "Sucesso": {"Verdadeiro": [{"Msg": "OK"}]}}]


TRIM = [(f"S5A2025{q}", f"{q}.º Trimestre de 2025") for q in (1, 2, 3, 4)] + \
       [(f"S5A2026{q}", f"{q}.º Trimestre de 2026") for q in (1, 2)]
GEOS = [("PT", "Portugal", "1"), ("1A01106", "Lisboa", "5"), ("1A0110601", "Ajuda", "6"),
        ("1B01503", "Almada", "5"), ("1B0150314", "União das freguesias de Charneca de Caparica e Sobreda", "6"),
        ("1B0150303", "Costa da Caparica", "6")]


def _linhas_mediana(periodo_id):
    base = 3000 + int(periodo_id[-1]) * 10
    out = []
    for cod, nome, nivel in GEOS[1:]:
        if cod == "1B0150303":  # freguesia sem dados (menos de 33 vendas)
            out.append({"geocod": cod, "geodsg": nome, "dim_3": "H1", "dim_3_t": "Total"})
            continue
        for d3, t, delta in (("H1", "Total", 0), ("H11", "Novos", 150), ("H12", "Existentes", -20)):
            out.append({"geocod": cod, "geodsg": nome, "dim_3": d3, "dim_3_t": t,
                        "ind_string": f"{base + delta}", "valor": str(base + delta)})
    return out


def fake_get_json(url, params, tentativas=4):
    varcd = params["varcd"]
    if url == ad.URL_META:
        if varcd == ad.IND_MEDIANA:
            return _meta(TRIM, GEOS, [("H1", "Total"), ("H11", "Novos"), ("H12", "Existentes")])
        if varcd == ad.IND_QUARTIS:
            return _meta([("S7A2025", "2025")])
        if varcd == ad.IND_AVALIACAO:
            return _meta([("S3A202609", "Setembro de 2026"), ("S3A202610", "Outubro de 2026")])
        return _meta(TRIM)
    pid = params["Dim1"]
    if varcd == ad.IND_MEDIANA:
        linhas = _linhas_mediana(pid)
        rotulo = dict(TRIM)[pid]
    elif varcd == ad.IND_VENDAS:
        linhas = [{"geocod": "1A01106", "valor": "8235"}, {"geocod": "1B0150314", "valor": "612"}]
        rotulo = dict(TRIM)[pid]
    elif varcd == ad.IND_TIPOLOGIA:
        linhas = [{"geocod": "1B0150314", "dim_3_t": "T2", "valor": "3300"},
                  {"geocod": "1B0150314", "dim_3_t": "T3", "valor": "3100"}]
        rotulo = dict(TRIM)[pid]
    elif varcd == ad.IND_QUARTIS:
        linhas = [{"geocod": "1B01503", "dim_3_t": q, "valor": v}
                  for q, v in (("1.º quartil", "2400"), ("2.º quartil", "3000"), ("3.º quartil", "3700"))]
        rotulo = "2025"
    else:
        linhas = [{"geocod": "1B01503", "dim_3_t": "Total", "valor": "2600"},
                  {"geocod": "1B01503", "dim_3_t": "Apartamentos", "valor": "2800"}]
        rotulo = "Outubro de 2026"
    return [{"Dados": {rotulo: linhas}, "Sucesso": {"Verdadeiro": [{"Msg": "OK"}]}}]


@pytest.fixture
def saida(monkeypatch):
    monkeypatch.setattr(ad, "_get_json", fake_get_json)
    return ad.construir(datetime(2026, 12, 3, tzinfo=timezone.utc))


def test_categorias_ordenadas_por_categ_ord():
    meta = _meta(TRIM)[0]
    assert [c["cat_id"] for c in ad.categorias(meta)["1"]][-1] == "S5A20262"


def test_valor_numerico_trata_omissoes():
    assert ad.valor_numerico({"valor": "3435"}) == 3435
    assert ad.valor_numerico({"valor": "3 435"}) == 3435
    assert ad.valor_numerico({}) is None
    assert ad.valor_numerico({"valor": "x"}) is None


def test_geografia_tem_concelhos_e_freguesias(saida):
    g = saida["geo"]
    assert g["1B01503"]["tipo"] == "concelho"
    assert g["1B0150314"] == {"nome": "União das freguesias de Charneca de Caparica e Sobreda",
                              "tipo": "freguesia", "concelho": "1B01503"}
    assert "PT" not in g


def test_freguesia_sem_dados_e_removida(saida):
    assert "1B0150303" not in saida["geo"]


def test_serie_de_mediana_com_ultimo_trimestre(saida):
    s = saida["mediana"]["1B0150314"]
    assert saida["trimestres"][-1] == "2.º Trimestre de 2026"
    assert len(s["total"]) == 6  # só há 6 trimestres na resposta simulada
    assert s["total"][-1] == 3020 and s["novos"][-1] == 3170 and s["existentes"][-1] == 3000


def test_restantes_indicadores(saida):
    assert saida["vendas_12m"]["1B0150314"] == 612
    assert saida["tipologia"]["valores"]["1B0150314"] == {"T2": 3300, "T3": 3100}
    assert saida["quartis_concelho"] == {"periodo": "2025", "valores": {"1B01503": [2400, 3000, 3700]}}
    assert saida["avaliacao_bancaria"]["valores"]["1B01503"]["Apartamentos"] == 2800
    assert saida["gerado_em"] == "2026-12-03T00:00:00Z"


def test_validar_recusa_resultado_pequeno(saida):
    with pytest.raises(RuntimeError, match="suspeito"):
        ad.validar(saida)


def test_erro_do_ine_e_propagado(monkeypatch):
    monkeypatch.setattr(ad, "_get_json", lambda *a, **k: [{"Sucesso": {"Falso": [{"Msg": "Indicador inexistente"}]}}])
    with pytest.raises(RuntimeError, match="Indicador inexistente"):
        ad.obter_metadados("9999999")


def test_categorias_aceita_lista_de_dimensoes():
    meta = {"Dimensoes": {"Categoria_Dim": [
        {"Dim_Num1": [{"cat_id": "S5A20261", "categ_cod": "S5A20261", "categ_dsg": "1.º T", "categ_ord": "1"},
                      {"cat_id": "S5A20262", "categ_cod": "S5A20262", "categ_dsg": "2.º T", "categ_ord": "2"}]},
        {"Dim_Num2": [{"cat_id": "PT", "categ_cod": "PT", "categ_dsg": "Portugal", "categ_ord": "1", "categ_nivel": "1"}]},
    ]}}
    c = ad.categorias(meta)
    assert [x["cat_id"] for x in c["1"]] == ["S5A20261", "S5A20262"]
    assert c["2"][0]["categ_dsg"] == "Portugal"


def test_categorias_explica_estrutura_desconhecida():
    with pytest.raises(RuntimeError, match="Estrutura de metadados inesperada"):
        ad.categorias({"Dimensoes": {"Categoria_Dim": {"x": 1}}})
