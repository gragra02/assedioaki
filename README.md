# AssédioAki — Santa Catarina

> **Você não está sozinha.** Plataforma acolhedora de orientação, mapa aproximado de segurança e registro protegido de relatos de violência e assédio em Santa Catarina.

🌐 **Site no ar:** [assedioaki.com.br](https://assedioaki.com.br/)

---

## 💜 A visão social — por que o AssédioAki existe

A violência contra a mulher é uma realidade que muitas vezes acontece em silêncio. Os números mostram a dimensão do problema:

- **92% das pessoas que sofreram assédio não denunciaram** (Mapa do Assédio – KPMG, 2024). Os motivos mais citados são o medo de que a denúncia não seja investigada (27%), o medo de retaliação ou exposição (22%) e a preocupação com a integridade física ou psicológica (18%).
- Os processos trabalhistas por assédio no TST cresceram de **6.367 em 2023 para 12.813 em 2025**.
- O Fórum Brasileiro de Segurança Pública registrou aumento de **5,0% nos casos de assédio sexual** e de **5,7% nos de importunação sexual** entre 2024 e 2025.

O AssédioAki nasce para quebrar esse silêncio — com acolhimento, informação e proteção:

- **Denúncia anônima, sem cadastro obrigatório.** Ninguém precisa se identificar para contar o que aconteceu.
- **Mapa de calor de segurança**, com relatos aproximados, para que cada mulher saiba o que acontece perto dela — e para que vítimas se ajudem.
- **Ajuda imediata:** telefones 190 (emergência), 180 (apoio à mulher, 24h), 181 (denúncia anônima em SC) e WhatsApp de apoio.
- **Saída rápida:** a qualquer momento, a tecla ESC leva para uma tela de disfarce.
- **Linguagem simples e acolhedora**, pensada para quem está em um momento difícil.

> ⚠️ **Em perigo imediato, ligue 190. Para apoio à mulher 24h, ligue 180.**

---

## 🛡️ A visão de segurança — privacidade por desenho

A segurança não é um recurso do AssédioAki: ela é a base do projeto. Cada decisão técnica foi tomada para proteger quem relata:

- **Criptografia de ponta a ponta:** os dados sensíveis do relato são cifrados com **AES-GCM 256 bits**, com chave derivada por **PBKDF2** (salt e IV aleatórios).
- **Anonimato por padrão:** não é preciso criar conta nem informar nome, e-mail ou telefone.
- **Localização aproximada:** o mapa nunca mostra o endereço exato. As coordenadas passam por uma grade de anonimização (~660 m) e por um deslocamento aleatório de 200 a 500 m. É possível ainda registrar um relato "virtual", só com cidade e setor aproximado.
- **Separação entre dados públicos e privados:** o mapa público lê uma visão restrita do banco (`reports_public`), com poucas colunas. Os dados completos ficam em uma tabela separada, protegida por políticas de acesso por linha (RLS) no Supabase.
- **PIN de acesso:** cada relato tem um PIN definido pela própria pessoa, que permite acompanhar o caso sem se identificar. O PIN não é guardado em rascunhos no aparelho.
- **Sem rastros desnecessários:** o app avisa com honestidade que o histórico do navegador não é apagado pela saída rápida.

---

## 💻 A visão de tecnologia

| Camada | Tecnologias |
|---|---|
| **Interface** | React, TypeScript, Vite, Leaflet (mapa) |
| **Backend / BaaS** | Supabase (Auth, Banco de Dados, TLS 1.3, AES-256) |
| **Banco de dados** | PostgreSQL + PostGIS, Row Level Security (RLS) |
| **Hospedagem** | Vercel / GitHub Pages |

**Como o sistema funciona, em resumo:** a primeira camada, que é a interface, chama a segunda, que faz o processamento e a comunicação, que chama a terceira, que armazena os dados — e a resposta volta pelo mesmo caminho, em menos de 2 segundos.

**Qualidade do código:** testes automatizados para as partes críticas (criptografia, PIN, localização, anonimização), verificação de tipos com TypeScript e deploy automatizado por GitHub Actions.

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

---

## 🗺️ Próximos passos

- Versão mobile (Apple App Store e Google Play Store)
- Moderação por PLN (Processamento de Linguagem Natural)
- Parcerias com órgãos públicos
- Expansão para todo o Brasil
- Módulo de BI (Business Intelligence)
- Alerta de relato duplicado: avisar quando a pessoa repete um relato igual no mesmo local, pedindo confirmação — como o aviso do Pix

---

## 👩‍💻 Equipe

- **Graziele da Silva** — autora
- **Josué Monteiro de Sousa** — coautor
- **Profª. Daniela Amorim** — orientadora

Projeto Técnico II — Faculdade Municipal de Palhoça (FMPSC), 2026.

---

*Feito com cuidado, para que nenhuma mulher se sinta sozinha.* 💜
