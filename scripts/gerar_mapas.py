"""
Gera os mapas usados na página e no PDF a partir da CAOP (Carta Administrativa
Oficial de Portugal, Direção-Geral do Território), em GeoJSON.

Corre-se uma vez (os limites não mudam todos os meses):
    python -m scripts.gerar_mapas /caminho/para/caop_GeoJSON

Usa a versão da CAOP anterior à reposição de freguesias de 2025 (Lei 25-A/2025),
porque é essa a geografia que o INE usa nas estatísticas de preços (NUTS 2024).

Saída:
  data/mapa/concelhos.json      todos os concelhos, simplificados (mapa de concelhos vizinhos)
  data/mapa/f-<DICO>.json       freguesias de cada concelho com preços por freguesia no INE
Coordenadas em metros (projeção local), arredondadas a 50 m (concelhos) ou 10 m (freguesias), com o eixo y para norte.
"""
from __future__ import annotations

import json
import math
import os
import sys

from shapely.geometry import shape, mapping
from shapely.ops import unary_union

LAT_REF = {"cont": 39.5, "madeira": 32.75, "acores": 38.4}


def ler(caminho):
    with open(caminho, encoding="utf-8-sig") as f:
        return json.load(f)["features"]


def grupo(dico: str) -> str:
    return "madeira" if dico.startswith("3") else "acores" if dico.startswith("4") else "cont"


def anel(coords, escala=10):
    pts, ant = [], None
    for x, y in coords:
        p = [round(x / escala), round(y / escala)]
        if p != ant:
            pts.append(p)
            ant = p
    return pts if len(pts) >= 4 else None


def aneis(geom, escala=10):
    """Lista de anéis exteriores (ignora buracos: à escala do mapa não se veem)."""
    polis = [geom] if geom.geom_type == "Polygon" else list(geom.geoms)
    out = []
    for p in polis:
        a = anel(p.exterior.coords, escala)
        if a:
            out.append(a)
    return out


def projetar_lonlat(geom, lat_ref):
    k = math.cos(math.radians(lat_ref)) * 111320
    import shapely
    return shapely.transform(geom, lambda c: c * [k, 110540])


def caixa(geom, escala=10):
    a, b, c, d = geom.bounds
    return [round(a / escala), round(b / escala), round(c / escala), round(d / escala)]


def main(caop: str, saida: str = "data/mapa") -> None:
    os.makedirs(saida, exist_ok=True)
    precos = json.load(open("data/precos.json", encoding="utf-8"))
    geo = precos["geo"]

    # Concelhos: ficheiro único em lon/lat (CRS84), projetado por grupo de ilhas/continente
    conc = {}
    for f in ler(os.path.join(caop, "Portugal_Municipalities.geojson")):
        dico = f["properties"]["DICO"]
        g = projetar_lonlat(shape(f["geometry"]), LAT_REF[grupo(dico)]).simplify(220, preserve_topology=True)
        conc[dico] = {"g": grupo(dico), "b": caixa(g, 50), "p": aneis(g, 50)}
    with open(os.path.join(saida, "concelhos.json"), "w", encoding="utf-8") as fh:
        json.dump(conc, fh, separators=(",", ":"))

    # Freguesias: só concelhos para os quais o INE publica preços por freguesia
    precisa = {}
    for cod, g in geo.items():
        if g["tipo"] == "freguesia":
            precisa.setdefault(cod[3:7], set()).add(cod[3:])

    fontes = [os.path.join(caop, "ContinenteFreguesias.geojson"), os.path.join(caop, "Madeira", "MadeiraFreguesias.geojson")]
    acores = os.path.join(caop, "Açores")
    if os.path.isdir(acores):
        fontes += [os.path.join(acores, n) for n in os.listdir(acores) if n.endswith("Freguesias.geojson")]
    por_conc: dict[str, dict] = {}
    for fonte in fontes:
        for f in ler(fonte):
            p = f["properties"]
            dicofre = p.get("Dicofre") or p.get("DICOFRE")
            dico = dicofre[:4]
            if dico in precisa:
                por_conc.setdefault(dico, {})[dicofre] = shape(f["geometry"])

    em_falta = []
    for dico, fregs in sorted(por_conc.items()):
        simpl = {k: v.simplify(20, preserve_topology=True) for k, v in fregs.items()}
        contorno = unary_union(list(fregs.values())).simplify(25, preserve_topology=True)
        doc = {"b": caixa(contorno), "contorno": aneis(contorno), "f": {k: aneis(v) for k, v in simpl.items()}}
        with open(os.path.join(saida, f"f-{dico}.json"), "w", encoding="utf-8") as fh:
            json.dump(doc, fh, separators=(",", ":"))
        em_falta += sorted(precisa[dico] - set(fregs))
    sem_ficheiro = sorted(set(precisa) - set(por_conc))
    tamanho = sum(os.path.getsize(os.path.join(saida, n)) for n in os.listdir(saida))
    print(f"{len(conc)} concelhos, {len(por_conc)} ficheiros de freguesias, {tamanho / 1024:.0f} KB no total")
    print("Freguesias do INE sem limite na CAOP:", em_falta or "nenhuma")
    print("Concelhos sem ficheiro de freguesias:", sem_ficheiro or "nenhum")


if __name__ == "__main__":
    main(sys.argv[1])
