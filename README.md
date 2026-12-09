# W · Controle Walter

Sistema web (com app instalável no celular) com os controles do Walter, organizado em **módulos**:

| # | Módulo | Para quê |
|---|---|---|
| 1 | ⚡ **Controle de Bateria** | Venda de baterias: custos, venda, lucro, margem, comissões, tabela de preços e documentos para o cliente |
| 2 | 🏗️ **Reforma Casa** | Controle da obra: etapas da reforma, custos (pedreiro, ajudante, arquiteto, materiais…), profissionais e comprovantes |
| 3 | 💰 **Planilha financeira** | Contas a pagar (únicas, parceladas, fixas mensais) e empréstimos a receber (parcelas, recebimentos, saldo) |

A tela **Início** mostra um resumo dos três módulos; o botão com o nome do módulo no topo troca de módulo.

🔗 **Acesse:** https://walterkohut04-ctrl.github.io/controle-baterias/

---

## Módulo 1 — Controle de Bateria

Criado a partir da planilha `Baterias_Full.xlsx`, aba **Jun.** (17 vendas e a tabela de preços já vêm carregadas).

### Abas

| Aba | Para quê |
|---|---|
| **Painel** | Total custo, total venda, lucro bruto, lucro líquido e margem (igual ao topo da planilha), com filtros por ano/mês/cliente; vendas por mês; resumo por cliente e por modelo; alertas (vendas em aberto, pagamento “A definir”, margem baixa). |
| **Vendas** | Lista completa com ordenação, busca, filtro (em aberto / OK), totais, editar, duplicar, excluir e exportar para Excel. Clique no status para marcar como OK. 📎 abre os documentos do modelo da venda. |
| **Nova venda** | Entrada rápida: escolha o modelo, carregador e indicador → o custo vem da tabela de preços. Mostra o cálculo na hora e um **preço sugerido** para atingir a meta de margem. “Salvar e lançar outra” mantém cliente e data. No celular há o botão **+** em todas as telas. |
| **Preços** | Valor antigo × valor atual de baterias, carregadores e indicador, com variação %, histórico e venda sugerida. Ao atualizar um preço, o valor atual vira “valor antigo” automaticamente. |
| **Documentos** | Anexe fichas técnicas, certificados, manuais, garantias e fotos, vinculados a cada modelo. Selecione vários ou use **“Enviar kit do modelo”** para mandar tudo de uma vez: no celular abre direto o compartilhamento (WhatsApp, e-mail…); no computador baixa os arquivos e abre o e-mail com o texto pronto. |
| **Usuários** | (modo nuvem) Cadastro de usuários com perfil **Administrador** ou **Operador**. |
| **Config.** | Imposto sobre o lucro (24%), meta de margem (20%), backup geral/restauração e reimportação da planilha. |

### Fórmulas (iguais às da planilha)
- **Custo Tecnopemt** = Indicador + Carregador + Bateria
- **Lucro s/ imposto** = Valor da venda − Custo
- **Lucro c/ imposto** = Lucro s/ imposto × (1 − 24%)
- **Margem** = Lucro c/ imposto ÷ Valor da venda
- **Preço sugerido** = Custo ÷ (1 − meta ÷ (1 − imposto))

---

## Módulo 2 — Reforma Casa

| Aba | Para quê |
|---|---|
| **Painel** | Orçamento × gasto total, pago, a pagar, saldo do orçamento, andamento da obra (%); orçado × gasto por etapa; gastos por categoria, por profissional e por mês; próximos pagamentos. |
| **Diárias** | Pedreiro, ajudante e equipe numa tela só: **＋ Dia** (ou **½**) lança a diária de hoje com um toque, **Lançar todos** marca a equipe inteira, **Ontem**/data para dias anteriores. Quadro da semana (toque no quadradinho: ✓ → ½ → apagar), custo da semana e **Acerto** por profissional (marca as diárias em aberto como pagas, com resumo para WhatsApp e chave Pix). As diárias entram em Gastos e no Painel como mão de obra. |
| **Etapas** | Lista da reforma em ordem (carregue as **etapas sugeridas** e ajuste): status (a fazer / em andamento / concluída), % de andamento, valor orçado, datas previstas, responsável, fotos e documentos da etapa (📎). |
| **Gastos** | Lançamentos com data, categoria (mão de obra, material, projeto/arquiteto, taxas, locação, frete/entulho…), etapa, profissional, loja, **quantidade × valor unitário** (ex.: 5 diárias × R$ 250), pago / a pagar com vencimento, forma de pagamento, NF/recibo e comprovante anexado. Filtros, busca e exportar Excel. |
| **Profissionais** | Pedreiro, ajudante, arquiteto, eletricista, lojas… com telefone/WhatsApp, Pix, forma de cobrança (diária, empreitada, m²…) e valor combinado. Ao lançar uma diária, o valor vem do cadastro. Mostra quanto já foi pago a cada um. |
| **Dados da obra** | Nome, endereço, orçamento total, início, previsão de término e documentos gerais (projeto, alvará, pedidos à Prefeitura, fotos do “antes”). |

## Módulo 3 — Planilha financeira

| Aba | Para quê |
|---|---|
| **Resumo** | Contas vencidas, a pagar e pago no mês, a receber no mês, saldo de empréstimos; agenda dos próximos 30 dias (pagar e receber); fluxo dos próximos 6 meses; contas por categoria; a receber por pessoa. |
| **Contas a pagar** | Navegação por mês, filtros (a pagar / vencidas / pagas / categoria), lançamento **único, parcelado (1/10, 2/10…) ou fixo mensal**, marcar como paga com um clique (valor pago com juros/desconto), boleto/comprovante anexado, exportar Excel. |
| **Empréstimos** | Quem pegou, valor, juros % a.m. (parcela sugerida pela tabela Price), nº de parcelas e 1º vencimento — ou pagamento livre com previsão. Registro de recebimentos, saldo, parcelas pagas/atrasadas, quitação, contrato anexado, exportar Excel. |

> A importação das planilhas de contas e empréstimos será feita a partir dos arquivos-base.

### Quem vê o quê
Os módulos **Reforma Casa** e **Planilha financeira** são pessoais: no modo de vários usuários só o **administrador** vê esses módulos (as regras de `firestore-login.rules` bloqueiam o acesso dos operadores). No modo código de acesso (o atual), tudo fica sob o seu código.

---

## Modo local × modo nuvem

O sistema já funciona assim que é publicado, em **modo local**: os dados ficam salvos no navegador do aparelho em que você está.

Para usar em **qualquer aparelho** (celular e computador vendo os mesmos dados), ative o **modo nuvem** com Firebase (plano gratuito Spark; os documentos ficam no próprio Firestore).

> Os módulos novos usam o mesmo Firebase e as mesmas regras — **não é preciso mudar nada no Firebase**: a regra `acesso/{código}/...` já cobre as coleções novas (`obra_*`, `fin_*`, `pessoal_*`).

### Uso pessoal (código de acesso) — padrão
1. Em https://console.firebase.google.com crie um projeto (ex.: `controle-baterias`).
2. **Firestore Database** → *Criar banco de dados* → região `southamerica-east1` (São Paulo) → modo produção.
3. **Firestore → Regras**: cole [`firestore.rules`](firestore.rules), troque `TROQUE-PELO-SEU-CODIGO` pelo seu código de acesso e publique.
4. **Configurações do projeto → Seus apps → Web (`</>`)**: registre o app e copie o `firebaseConfig` para [`firebase-config.js`](firebase-config.js).
5. Abra o sistema, digite o código de acesso e clique em **Importar dados da planilha**.

O código fica salvo no aparelho; “Sair” remove-o daquele aparelho.

### Vários usuários (e-mail e senha) — quando quiser liberar para outras pessoas
1. Ative **Authentication → E-mail/senha** e adicione `walterkohut04-ctrl.github.io` em *Domínios autorizados*.
2. Use as regras de [`firestore-login.rules`](firestore-login.rules) e coloque `window.USAR_LOGIN = true` em `firebase-config.js`.
3. No sistema: **Primeiro acesso (admin)** → depois cadastre os usuários na aba **Usuários**.
   - **Administrador**: vê custos, lucros e margens; altera preços; gerencia usuários.
   - **Operador**: lança vendas (custo preenchido pela tabela, sem ver), vê valores de venda e usa os documentos.
   (Os dados do modo código não passam automaticamente: use Config. → Exportar/Importar backup.)

## Instalar como app
- **Android/Chrome**: botão **📲 Instalar app** no topo.
- **iPhone**: Safari → Compartilhar → *Adicionar à Tela de Início*.

## Arquivos
- `index.html` — página do app: visual (CSS) e carregamento dos módulos
- `js/base.js` — comum a todos: utilitários, armazenamento (local / Firebase), anexos, backup, acesso
- `js/baterias.js` — módulo 1, Controle de Bateria
- `js/obra.js` — módulo 2, Reforma Casa
- `js/financas.js` — módulo 3, Planilha financeira
- `js/app.js` — menu de módulos, tela Início e rotas (`#bat/vendas`, `#obra/gastos`, `#fin/contas`…)
- `firebase-config.js` — chave do Firebase (modo nuvem)
- `firestore.rules` — regras do banco (uso pessoal com código)
- `firestore-login.rules` — regras do banco (vários usuários)
- `manifest.webmanifest`, `sw.js`, `icons/` — app instalável (PWA)

### Como acrescentar um módulo novo
1. Crie `js/<modulo>.js` com um objeto `MOD_xxx` (id, nome, ícone, abas, componente e resumo) — use `js/obra.js` como modelo.
2. Inclua o arquivo no `index.html` (antes do `js/app.js`) e o objeto na lista `MODULOS` de `js/app.js`.
3. Coleções novas: acrescente em `js/base.js` (`COLS_PESSOAL` ou nova lista) para o modo local e o backup.

### Dados já existentes
Os dados das baterias continuam onde estavam (coleções `vendas`, `precos`, `clientes`, `documentos`…, banco local `controle-baterias`): a mudança de nome não apaga nem move nada.
