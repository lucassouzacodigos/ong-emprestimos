# Projeto Teste

Sistema web para registrar empréstimos e devoluções de equipamentos de uma ONG.
O app é uma SPA feita com React, Vite e TypeScript, conectada ao Firebase Authentication
e ao Cloud Firestore. O uso exige conexão com a internet.

## Executar localmente

1. Instale o Node.js (versão 20.19+ ou 22.12+).
2. Instale as dependências com `npm install`.
3. Configure as variáveis do Firebase em `.env.local`, usando `.env.example` como modelo.
4. Inicie o app com `npm run dev`.

Os valores `VITE_FIREBASE_*` são a configuração pública do cliente web. Não coloque
chaves de service account, senhas ou credenciais do Admin SDK no frontend.

## Configuração do Firebase

No Console do Firebase:

1. Crie o banco de dados do Cloud Firestore.
2. Ative o provedor **E-mail/senha** em Authentication.
3. Crie as contas da equipe em Authentication. O site não oferece cadastro público.
4. Publique o conteúdo de [`firestore.rules`](./firestore.rules) nas regras do Firestore.
5. Para cada pessoa autorizada, crie manualmente um documento em `staff/{UID}` com `active: true`,
   usando o UID mostrado em Authentication. A equipe não pode liberar novas contas pelo site.
6. Ao publicar o site, adicione o domínio de produção aos domínios autorizados do Authentication.

As regras permitem acesso apenas a usuários autenticados e incluídos na lista `staff`.
Elas também impedem exclusões
de clientes, itens, empréstimos e eventos de devolução para preservar o histórico. Não
use regras abertas como `allow read, write: if true`.

## Funcionalidades atuais

- Busca de clientes por prefixo de nome ou CPF; o CPF é validado e usado como identificador único.
- Cadastro de cliente com nome, CPF e telefone opcional.
- Cadastro e edição de itens, controlados por quantidade; itens podem ser arquivados sem apagar o histórico.
- Empréstimos com vários itens e previsão de devolução opcional.
- Devolução parcial por item, de um empréstimo inteiro ou de todos os empréstimos abertos de um cliente.
- Atualizações de estoque e operações de empréstimo/devolução feitas em transações do Firestore.

## Estrutura de dados

- `clients/{cpf}`: cadastro do cliente, com CPF normalizado como ID.
- `items/{itemId}`: catálogo e quantidades total/disponível.
- `loans/{loanId}`: cliente, linhas emprestadas, datas e situação.
- `loans/{loanId}/returns/{returnId}`: eventos de devolução para manter o histórico.

O cliente web usa Firestore diretamente; portanto, as regras de segurança publicadas no
Console são parte obrigatória da configuração. A configuração web do Firebase é pública;
proteja os dados com Authentication, regras restritivas e limites apropriados para a API key.

## Verificação

- `npm run build`: verificação TypeScript e build de produção.
- `npm run lint`: análise estática do projeto.
