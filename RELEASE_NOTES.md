# Prisma Capital Imóveis, Preço Real, versão 1.4

*Dezembro de 2026*

## Para que serve

Quando pedes um estudo de mercado, normalmente recebes preços do Idealista, que são os valores que os vendedores **pedem**. Esta ferramenta mostra o que se **pagou de facto**, com base nas escrituras registadas nas Finanças.

## De onde vêm os números

- O INE recebe da Autoridade Tributária os dados das escrituras de compra e venda de habitação (o preço declarado no IMT e as características da casa no IMI).
- Com esses dados, publica a cada trimestre o **preço mediano por m²** de cada concelho e, nas zonas maiores, de cada freguesia.
- Mediana quer dizer que metade das casas foi vendida abaixo desse valor e metade acima.
- É informação oficial, pública e gratuita. Não há subscrição a pagar.

Fomos ver as alternativas pagas. A Casafari, para Portugal, usa exatamente estes dados do INE. A Confidencial Imobiliário tem dados próprios, mas reportados pelas agências e não pelas escrituras, e o acesso detalhado é só para agências aderentes.

## Como usar

Foi pensada primeiro para o telemóvel. No iPhone, abre no Safari e escolhe Partilhar › Adicionar ao ecrã principal; no Android, o Chrome sugere instalar. Fica como uma aplicação, com ícone próprio.

1. Escreve o nome da **freguesia** ou do **concelho** (não é preciso acentos, "sao domingos" encontra São Domingos de Benfica).
2. Escreve a **área bruta privativa** que está na caderneta predial.
3. Escolhe se a casa é **usada** ou **nova**.
4. Se quiseres, indica a **tipologia** e o **preço pedido** pelo vendedor.

A página mostra:

- ✅ em grande, quanto o preço pedido está acima ou abaixo da mediana das escrituras;
- ✅ uma fita métrica com o preço pedido, a mediana da zona e a faixa onde estão metade das vendas do concelho;
- ✅ o valor de referência em euros para essa área;
- ✅ um mapa da zona, com a casa marcada e cada freguesia (ou concelho vizinho) pintada conforme o preço mediano, para ver logo se a zona é das mais caras ou das mais baratas à volta;
- ✅ a evolução nos últimos dois anos (arrasta o dedo no gráfico para ver cada trimestre) e quantas casas se venderam;
- ✅ quanto os bancos estão a avaliar, em média, nesse concelho;
- ✅ o botão **Partilhar PDF**, que cria uma análise de uma página com a marca da Prisma Capital e a envia diretamente pelo WhatsApp, email ou outra aplicação (no computador, o PDF é descarregado);
- ✅ o botão **Copiar link**, para quem preferir abrir a análise interativa.

O endereço da página guarda o que preencheste, por isso podes partilhar o link de uma análise.

## O que tens de ter em conta

- 🟡 É o valor **típico da zona**, não o valor daquela casa. Andar, vista, estado, garagem e exposição solar podem mudar o preço bastante.
- 🟡 Se escolheres uma tipologia (T2, T3…), o valor de referência passa a ser o dessa tipologia. O INE não separa aí casas novas e usadas, por isso esse valor inclui as duas.
- 🟡 O valor de escritura às vezes fica **abaixo do que foi realmente pago**, sobretudo em compras sem crédito.
- 🟡 O INE só publica um valor quando há pelo menos **33 vendas**. Em freguesias pequenas, a página usa o valor do concelho e avisa.
- 🟡 Há freguesias só nas zonas maiores (Grande Lisboa, Península de Setúbal, Porto, Algarve e concelhos com mais de 100 mil habitantes). Nos outros concelhos aparece o valor do concelho.
- 🟡 Os dados têm alguns meses de atraso: o trimestre mais recente costuma sair cerca de três a quatro meses depois de acabar.

## A marca

A aplicação usa a identidade da Prisma Capital Imóveis: uma casa dobrada em duas faces, como um prisma, com uma porta de luz âmbar. Os ficheiros do logotipo (fundo claro, fundo escuro e só o símbolo, em SVG e PNG) estão na pasta `marca/` do repositório, prontos para usar no email, nas redes sociais ou em documentos.

## Atualizações

Os dados atualizam-se sozinhos todos os meses, a partir do INE. Não precisas de fazer nada.

## Próximos passos possíveis

- Juntar comparáveis de anúncios (com histórico de descidas de preço), para ver a margem de negociação.
- Exportar a análise em PDF, para juntar a uma proposta.

Diz-nos o que te faz mais falta depois de experimentares.
