# Regras editoriais (seções 1 a 8, para a revisão automática dos avulsos)

Cópia das seções 1 a 8 de regras-editoriais.md (arquivos do projeto no Claude). Se uma regra mudar lá, copie aqui também.

## 1. Tom

- Apartidário e sóbrio, com a fonte de cada informação, sem narrar a tramitação.
- Notas verbais: o ângulo é o de quem pôs o tema na agenda lá fora. O texto é nosso: sem tradução de trechos longos, citações curtas entre aspas, com o crédito de cada veículo.

## 2. Fato, bastidor e fontes

- **Fato público e verificável** (o que aconteceu e quando, placar, cargos, partidos, estados, maiorias, regras e prazos de lei ou regimento, datas, conteúdo de documento oficial) é afirmado como fato, sem crédito de veículo, mesmo que tenha sido lido numa reportagem, e conferido em fonte oficial quando possível.
- **Bastidor** (negociações, relatos de fontes não identificadas, intenções, avaliações, números próprios do veículo, declarações dadas a ele) leva o crédito do veículo no começo ou no fim da frase, inclusive no resumo, e nunca é dado como fato.
- Nos avulsos, bastidor e afirmação de parte interessada levam já na primeira menção a ressalva "segundo [quem]; não confirmado em fonte oficial". Fato verificável não leva ressalva.
- **Fase da posição de parte:** quando a nota de uma entidade ou a defesa do governo se refere a uma versão anterior do texto (a proposta original, o texto anterior ao substitutivo), o texto diz isso já na primeira menção. Se o trecho criticado caiu depois, isso também vai para o resumo.
- **Norma citada por parte:** quando uma parte compara a proposta com uma regra em vigor, o texto cita a regra com as condições dela, conferidas na fonte oficial, e não só o número que a parte escolheu.
- **Texto final não lido:** se o texto aprovado não foi lido, a seção que descreve o que muda abre dizendo isso. Cada mecanismo é atribuído à fonte e à fase dela, e nada é escrito como "A PEC cria" sem essa atribuição.
- **Fonte primária primeiro:** quando o dado está no documento oficial ou em mais de um veículo, cita-se o documento ou o veículo mais direto. Quando duas fontes oficiais divergem num número, o texto registra a divergência.
- Toda lei citada entra em FONTES. Conteúdo de voto, acórdão ou decisão só entra com o documento em FONTES.
- Cada fonte e link existe e sustenta o que o texto afirma. Cada crédito é conferido contra a matéria de onde a informação veio.
- Números-chave são conferidos na fonte primária. O que só tiver fonte secundária é apontado a João.
- PDF: a proibição vale só para o rascunho no Console. Na revisão, Claude pode ler o PDF primário para conferir números e diz que fez isso.
- Antes de gravar uma atualização, reconferir na fonte o estado do caso (comissão, relator, pauta, contagens).


## 3. "Quem pautou"

- É o primeiro subtítulo. Pode nomear mais de um agente: todos os que pesaram no tema.
- **Teste antes de redigir:** cada nome é classificado como "tem voto ou poder formal" ou "pressionou de fora". Quem tem poder formal de decidir fica separado de quem influenciou ou pressionou; influência só entra documentada numa fonte.
- Nomeia a pessoa, e não só o cargo, com o registro oficial de inclusão em pauta como prova.
- Definições e contexto ficam fora dessa seção.
- Relatores ficam num bloco próprio, "Com parecer nas comissões".
- Em votação de PEC ou projeto com apensados, o pedido de preferência que decide qual texto vai a voto entra aqui, com autores e placar.

## 4. "A quem interessa"

- É sempre o segundo subtítulo, logo após "Quem pautou". Mostra os interessados (defensores, grupos afetados, stakeholders), o que cada um defende e como atua, sem julgar.
- **Teste:** só entra quem tem interesse documentado por fonte; se a fonte não documenta nenhum, a seção fica de fora. Contexto e argumento vão para outra seção. Parte de processo sem posição documentada não entra.
- Pessoa pública aparece sempre com cargo e com o motivo de estar no caso.
- **Lado oposto:** para cada interessado, inclusive quem pediu urgência, a posição oficial do lado oposto (mensagem de veto, nota técnica, parecer), com o mesmo grau de detalhe, no mesmo item do interessado.
  - Pedido do autor para retirar ou rever o próprio texto não é lado oposto.
  - O placar de um projeto amplo não serve de lado contrário para um item específico dele.
  - Manifestação que está na tramitação e não foi lida é citada como existente e não analisada.
  - Só quando nada contra constar na tramitação o texto diz "não há posição oficial documentada contra".

## 5. Título e destaque

- Nomeiam só quem tem o poder formal de pautar (podem ser mais de um agente ou um grupo). Em regra, o destaque nomeia quem pauta, e não o objeto; João pode trocar antes de publicar.
- Nos avulsos, o Sistema pede duas opções de destaque, ambas copiadas do título: uma com quem pautou, outra com o ângulo do texto. João escolhe. Na entrega, Claude mostra as duas.
- O limite de 90 do título é contado em caracteres, não em bytes: `python3 -c 'print(len(s))'` dá o número certo; `${#t}` pode contar bytes, a depender do locale.
- Quem pediu urgência ou pressionou aparece em "Quem pautou", mas o título não usa o verbo "pautar" para ele.
- Só atribuem a alguém o que uma fonte oficial lida registra; promessa que só aparece na imprensa não vai para o título.
- Busca: o título traz o termo que as pessoas buscam no Google para achar o caso (número da MP, do PL, da PEC, do tema ou da ação, nome da lei ou do caso; nas Notas verbais, o país, a instituição ou a pessoa central, em português), escrito como se busca ("MP 1.405"), sem tirar o agente. A primeira frase do resumo, com até 160 caracteres, repete o fato com o agente e esse termo, porque é ela que o Google mostra.

## 6. Redação

- Fase do caso com as palavras da fonte (pautado, vista, proclamação do resultado, concluído). Nunca "retomada" ou "volta a discutir" sem que a fonte diga isso.
- Voto não é resultado: até a proclamação, o voto do relator é "proposta do relator". Divergências e quem acompanhou entram numa frase.
- Votação em bloco: a emenda foi aprovada "em votação conjunta" com outras, e o placar não é dado como se fosse só dela.
- Fala de autoridade mantém o verbo exato e as condições ("pautar" não é "votar").
- Prazo legal: conferir a data de publicação da lei e dizer se o prazo cai no recesso (art. 57 da Constituição).
- Nenhuma causa presumida ("por isso", "após pressão de") sem fonte que a afirme. Não aproximar duas datas ("no mesmo dia em que") sem fonte que ligue os fatos.
- Critério declarado ao destacar alguns itens de uma lista.
- Quem ocupa hoje cada cargo citado; identificação de toda pessoa nomeada.
- Resultado registrado de sessões virtuais.
- Signatário ilegível de documento não é nomeado nem atribuído ao ocupante atual do cargo.
- Definir antes de usar: sigla ou instituição estrangeira é explicada na primeira menção. Homônimos (a ONG Artigo 19 e o artigo 19 da lei) são diferenciados na primeira menção.
- O resumo é literal, sem metáforas, e compreensível para quem não leu o texto.
- Atos sem conteúdo público (liminar ou despacho sem teor divulgado) ficam fora do texto e vão para LACUNAS.
- **Gentílico "estadunidense"** (sobretudo nas Notas verbais): para os Estados Unidos, sempre "estadunidense", nunca "americano", "norte-americano", "dos EUA" ou equivalentes, inclusive ao traduzir "American" ou "North American"; nos compostos também (sino-estadunidense, russo-estadunidense). O nome do país continua "Estados Unidos". Ficam de fora os nomes próprios (OEA, American Airlines, Copa América), o sentido continental (latino-americano, sul-americano, interamericano, e norte-americano quando inclui Canadá e México) e as citações de textos já publicados em português.
- **Links para o glossário:** na primeira ocorrência de um termo que tem verbete publicado no glossário do site (arquivos em `src/content/glossario/` do repositório), usado no mesmo sentido do verbete, o texto linka o verbete em `https://quempauta.com.br/glossario/<nome-do-arquivo>/`. Só o primeiro uso de cada termo leva link. Não há link no título, no destaque, no resumo, nos subtítulos, em citações nem em FONTES. O link não substitui a explicação do termo na primeira menção. Termo sem verbete fica sem link; nunca se inventa endereço de glossário.
- **Tamanho:** no máximo 900 palavras. Contagem antes de publicar, com ordem fixa de cortes: primeiro calendário e rodízios, depois contexto internacional, depois projeções de longo prazo.

## 7. Campos do frontmatter

- **Data:** o dia em que o texto foi ao ar, no horário de Brasília, não em UTC.
- **Poder** (avulsos): quem pautou, não quem decide agora. O texto explica quem decide.
- **Editoria:** Análise só quando as fontes documentam quem pautou; caso contrário, Explica.
- **Região** (Notas verbais): uma das sete do Sistema.
- **Rascunho:** marcado ao gravar. João desmarca para publicar.

## 8. Checklist antes de gravar

Ao entregar, Claude diz o que passou e o que não passou.

- [ ] Lado oposto em cada item de "A quem interessa", com o mesmo detalhe (seção 4).
- [ ] Ressalva de bastidor e de parte interessada na primeira menção; fato sem crédito (seção 2).
- [ ] Fase da posição de cada parte dita na primeira menção (e no resumo, se o trecho criticado caiu); norma citada por parte com as condições, conferida na fonte oficial; texto final não lido dito na seção do que muda, com cada mecanismo atribuído (seção 2).
- [ ] Pedido de preferência, se houve, em "Quem pautou", com autores e placar.
- [ ] Nenhuma causa presumida nem datas aproximadas sem fonte.
- [ ] Critério declarado ao destacar itens de uma lista.
- [ ] Toda lei citada nas fontes; toda fonte lida listada em FONTES, com a primária primeiro.
- [ ] No máximo 900 palavras.
- [ ] Links do glossário: primeira ocorrência de cada termo com verbete linkada, uma vez só, no mesmo sentido do verbete; nenhum link para verbete inexistente nem no título, destaque, resumo ou subtítulos (seção 6).
- [ ] Quem ocupa hoje cada cargo; identificação de toda pessoa nomeada.
- [ ] Resultado registrado de sessões virtuais.
- [ ] Números-chave conferidos na fonte primária; o que só tem fonte secundária apontado a João.
- [ ] Checagem mecânica: destaque com 1 a 4 palavras e presente no título; título com até 90 caracteres, contados em caracteres e não em bytes; nos avulsos, as duas opções de destaque mostradas a João; toda frase de bastidor com um veículo; cada crédito conferido contra a matéria; somas fechando.
- [ ] Notas verbais: gentílico "estadunidense"; placar de votação conferido no registro oficial.
- [ ] Frontmatter conforme a seção 7.
