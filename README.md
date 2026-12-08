# AssédioAki — Santa Catarina

> **Você não está sozinha.** Plataforma acolhedora de orientação, mapa aproximado de segurança e registro de relatos de violência e assédio em Santa Catarina.

🌐 **Site no ar:** [assedioaki.com.br](https://assedioaki.com.br/)

---

## 💜 A visão social — por que o AssédioAki existe

A violência contra a mulher é uma realidade que muitas vezes acontece em silêncio. Os números mostram a dimensão do problema:

- **92% das pessoas que sofreram assédio não denunciaram** (Mapa do Assédio – KPMG, 2024). Os motivos mais citados são o medo de que a denúncia não seja investigada (27%), o medo de retaliação ou exposição (22%) e a preocupação com a integridade física ou psicológica (18%).
- Os processos trabalhistas por assédio no TST cresceram de **6.367 em 2023 para 12.813 em 2025**.
- O Fórum Brasileiro de Segurança Pública registrou aumento de **5,0% nos casos de assédio sexual** e de **5,7% nos de importunação sexual** entre 2024 e 2025.

O AssédioAki nasce para quebrar esse silêncio — com acolhimento, informação e proteção:

- **Denúncia anônima, sem cadastro obrigatório.** Ninguém precisa se identificar para contar o que aconteceu.
- **Mapa de calor de segurança**, com localização aproximada por padrão, para que cada mulher saiba o que acontece perto dela — e para que vítimas se ajudem.
- **Ajuda imediata:** telefones 190 (emergência), 180 (apoio à mulher, 24h), 181 (denúncia anônima em SC) e WhatsApp de apoio.
- **Saída rápida:** a qualquer momento, a tecla ESC leva para uma tela de disfarce.
- **Linguagem simples e acolhedora**, pensada para quem está em um momento difícil.

> ⚠️ **Em perigo imediato, ligue 190. Para apoio à mulher 24h, ligue 180.**

---

## 🛡️ A visão de segurança — privacidade e transparência

O AssédioAki funciona como uma rede de apoio: para que uma mulher possa ajudar a outra, **parte do relato é pública**. Por isso, é importante saber o que aparece e o que não aparece.

**O que quem visita o site vê:** título, relato, categoria, cidade, referência de local digitada, ponto no mapa (quando houver), data, nível de risco, situação e comentários de apoio. Evite escrever nomes ou detalhes que identifiquem você.

**Como protegemos quem relata:**

- **Anonimato como opção:** não é preciso criar conta nem informar nome, e-mail ou telefone.
- **Localização aproximada por padrão:** o ponto é deslocado de 200 a 500 m, e o mapa agrupa relatos próximos. A pessoa pode escolher mostrar o local exato; em relatos anônimos ou virtuais, pode também não marcar nenhum ponto.
- **Dados sensíveis fora da área pública:** detalhes sobre o agressor e testemunhas não são gravados em texto aberto. Vão em um pacote cifrado com **AES-GCM 256 bits**, com chave derivada do PIN por **PBKDF2**.
- **PIN de 6 números:** permite consultar, editar e apagar o relato. O banco guarda apenas o hash do PIN e bloqueia por 15 minutos após 5 tentativas erradas.
- **Acesso controlado no banco:** o público lê uma visão restrita (`reports_public`). A tabela completa é protegida por políticas de acesso por linha (RLS), liberada para leitura direta só à administração.
- **Saída rápida:** disfarça a tela, mas não apaga o histórico do navegador.

---

## 💻 A visão de tecnologia

| Camada | Tecnologias |
|---|---|
| **Interface** | React, TypeScript, Vite, Tailwind CSS, Leaflet (mapa) |
| **Backend / BaaS** | Supabase (autenticação, API e funções no banco) |
| **Banco de dados** | PostgreSQL, com Row Level Security (RLS) |
| **Hospedagem** | Hostinger ([assedioaki.com.br](https://assedioaki.com.br/)) |

**Como o sistema funciona, em resumo:** a interface no navegador conversa com o Supabase, que aplica as regras de acesso e grava os dados no PostgreSQL. O formulário de contato é enviado por um script PHP na hospedagem.

**Qualidade do código:** testes automatizados para as partes críticas (criptografia, PIN, localização, relato duplicado) e verificação de tipos com TypeScript.

---

## 🚀 Como rodar o projeto

### Scripts principais

- `npm install` — instala as dependências
- `npm run dev` — inicia o servidor local em `http://localhost:3000`
- `npm test` — executa os testes automatizados
- `npm run lint` — verifica a tipagem TypeScript (`tsc --noEmit`)
- `npm run build` — gera o pacote de produção em `dist/`

### Variáveis de ambiente (`.env`)

Copie `.env.example` para `.env` e preencha:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua_chave_publica_anon
VITE_GOOGLE_CLIENT_ID=opcional_para_popup_google
```

> Nunca commite o arquivo `.env` nem nenhuma chave secreta.

### Banco de dados

Os scripts de segurança estão em `supabase/migrations/`. Eles pressupõem que as tabelas do projeto já existem no Supabase.

### Publicação

Rode `npm run build` e envie o conteúdo da pasta `dist/` (incluindo o `.htaccess`) para a Hostinger.

---

## 🗺️ Próximos passos

- Moderação de comentários e relatos, inclusive com PLN (Processamento de Linguagem Natural)
- Limite de envios no servidor
- Proteção contra bloqueio de um relato por tentativas de PIN de terceiros
- Atualização da situação do relato pela administração
- Versão mobile (Apple App Store e Google Play Store)
- Parcerias com órgãos públicos
- Expansão para todo o Brasil
- Módulo de BI (Business Intelligence)

---

## 👩‍💻 Equipe

- **Graziele da Silva** — autora
- **Josué Monteiro de Sousa** — coautor
- **Profª. Daniela Amorim** — orientadora

Projeto Técnico II — Faculdade Municipal de Palhoça (FMPSC), 2026.

---

*Feito com cuidado, para que nenhuma mulher se sinta sozinha.* 💜
