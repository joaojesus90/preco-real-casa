# Prisma Capital Imóveis, Preço Real

Página simples que mostra quanto se pagou, de facto, por metro quadrado numa freguesia ou concelho, com base em **escrituras reais** e não em preços pedidos em anúncios.

Escolhe-se o concelho, a freguesia (quando existe) e a área da caderneta predial, e a página devolve:

- a mediana €/m² das vendas dos últimos 12 meses, para casas usadas, novas ou todas;
- o valor de referência em euros para a área indicada;
- a comparação com o preço pedido, se for indicado;
- onde esse valor fica dentro do concelho (1.º a 3.º quartil);
- a evolução nos últimos 8 trimestres, o número de vendas e a mediana da avaliação bancária do concelho.

Não precisa de servidor nem de chaves: é uma página estática (`index.html`) que lê `data/precos.json`.

## Fontes

Todos os dados são públicos e gratuitos, da API do INE (sem chave):

| Indicador | Código INE | Detalhe | Periodicidade |
|---|---|---|---|
| Valor mediano das vendas, últimos 12 meses (€/m²), por categoria (total, novos, existentes) | [0012234](https://www.ine.pt/xurl/indx/0012234/PT) | Concelho e freguesia | Trimestral |
| Vendas de alojamentos familiares, últimos 12 meses (N.º) | [0014363](https://www.ine.pt/xurl/indx/0014363/PT) | Concelho (e freguesia, quando publicado) | Trimestral |
| Valor mediano das vendas, últimos 12 meses (€/m²), por tipologia | [0012241](https://www.ine.pt/xurl/indx/0012241/PT) | Conforme publicado | Trimestral |
| Vendas de alojamentos familiares (€/m²), quartis | [0013042](https://www.ine.pt/xurl/indx/0013042/PT) | Concelho | Anual |
| Valor mediano de avaliação bancária (€/m²), por tipo de construção | [0012248](https://www.ine.pt/xurl/indx/0012248/PT) | Concelho | Mensal |

Os preços de venda vêm de dados administrativos da Autoridade Tributária (IMT para o preço, IMI para as características da casa), tratados e anonimizados pelo INE. O INE só publica um valor quando há pelo menos 33 vendas no período, por isso há freguesias e categorias sem valor. Ao nível de freguesia, os dados existem para a Grande Lisboa, Península de Setúbal, Área Metropolitana do Porto, Algarve e outros concelhos com mais de 100 mil habitantes.

## Limitações

- É o valor típico da zona, não o valor de uma casa concreta.
- O valor declarado na escritura pode ficar abaixo do que foi realmente pago.
- Os quartis são anuais e só por concelho; a mediana é trimestral e pode chegar à freguesia.
- A avaliação bancária não é preço de venda.

## Como funciona

```
scripts/atualizar_dados.py   recolhe os dados do INE e grava data/precos.json
tests/                        testes com respostas simuladas no formato da API
.github/workflows/            corre o script no dia 28 de cada mês e grava os dados
index.html                    a página (HTML, CSS e JavaScript, sem dependências)
manifest.webmanifest, sw.js   instalação no ecrã inicial e abertura offline
fonts/archivo.woff2           tipo de letra Archivo (licença OFL, em fonts/OFL.txt)
icons/                        ícones da aplicação
marca/                        logotipo Prisma Capital Imóveis (SVG e PNG)
relatorio.js                  relatório PDF gerado no telemóvel (jsPDF, em vendor/)
mapa.js                       mapa de calor da zona (SVG na página, vetorial no PDF)
scripts/gerar_mapas.py        gera data/mapa/ a partir da CAOP (corre-se uma vez)
data/mapa/                    limites simplificados de concelhos e freguesias
fonts/pdf/                    instâncias estáticas do Archivo para o PDF
```

O script lê os códigos das categorias (trimestres, tipologias, etc.) a partir dos metadados de cada indicador, por isso não precisa de ser alterado quando o INE publica um trimestre novo. Antes de gravar, confirma que o resultado não está incompleto; se falhar, os dados anteriores ficam como estavam.

### Correr localmente

```bash
pip install -r requirements.txt -r requirements-dev.txt
python -m pytest -q
python -m scripts.atualizar_dados data
python -m http.server 8000     # abrir http://localhost:8000
```

### Publicar no GitHub Pages

1. Settings › Pages › Source: **Deploy from a branch**, branch `main`, pasta `/ (root)`.
2. Actions › **Atualizar dados do INE** › Run workflow (a primeira vez, para gerar os dados).

## Mapas

Os limites de concelhos e freguesias vêm da Carta Administrativa Oficial de Portugal (CAOP), da Direção-Geral do Território, em GeoJSON ([nmota/caop_GeoJSON](https://github.com/nmota/caop_GeoJSON)). Usa-se a versão anterior à reposição de freguesias de 2025 (Lei 25-A/2025), porque é essa a geografia das estatísticas do INE: as 369 freguesias do continente e as 10 do Funchal com preços publicados têm todas limite correspondente. Para regenerar:

```bash
pip install shapely
python -m scripts.gerar_mapas /caminho/para/caop_GeoJSON
```

## Licença dos dados

Dados do INE, Instituto Nacional de Estatística, reutilizados com indicação da fonte.
